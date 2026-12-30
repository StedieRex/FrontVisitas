import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ClientCaseService } from '../../../core/services/client-case/client-case.service';
import {
  Agent,
  ClientCase,
  ClientCaseDetail,
  CsvImportError,
  CondensedCsvErrorGroup,
  CsvVisualRow,
  ErrorColorPalette
} from '../../../core/models/client-case.model';

const ERROR_PALETTES: ErrorColorPalette[] = [
  { name: 'Rojo', bg: '#fde8e8', border: '#e02424', text: '#9b1c1c', badgeBg: '#e02424', badgeText: '#ffffff' },
  { name: 'Ámbar', bg: '#fef3c7', border: '#d97706', text: '#92400e', badgeBg: '#d97706', badgeText: '#ffffff' },
  { name: 'Índigo', bg: '#e0e7ff', border: '#4f46e5', text: '#3730a3', badgeBg: '#4f46e5', badgeText: '#ffffff' },
  { name: 'Púrpura', bg: '#f3e8ff', border: '#9333ea', text: '#6b21a8', badgeBg: '#9333ea', badgeText: '#ffffff' },
  { name: 'Turquesa', bg: '#ccfbf1', border: '#0d9488', text: '#115e59', badgeBg: '#0d9488', badgeText: '#ffffff' },
  { name: 'Rosa', bg: '#fce7f3', border: '#db2777', text: '#9d174d', badgeBg: '#db2777', badgeText: '#ffffff' },
  { name: 'Cian', bg: '#cffafe', border: '#0891b2', text: '#155e75', badgeBg: '#0891b2', badgeText: '#ffffff' },
  { name: 'Lima', bg: '#ecfccb', border: '#65a30d', text: '#3f6212', badgeBg: '#65a30d', badgeText: '#ffffff' }
];

@Component({
  selector: 'app-agent-assignment',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './agent-assignment.html',
  styleUrl: './agent-assignment.scss'
})
export class AgentAssignment implements OnInit {
  private clientCaseService = inject(ClientCaseService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  selectedFile: File | null = null;
  unassignedCases: ClientCase[] = [];
  selectedCaseIds = new Set<number>();
  targetUserId: number | null = null;

  inspectedCase: ClientCaseDetail | null = null;
  isLoadingDetail = false;
  addressErrorMessage = '';

  isImporting = false;
  isAssigning = false;
  isLoadingCases = false;
  successMessage = '';
  errorMessage = '';

  // Estado del visor visual de CSV y errores condensados
  csvHeaders: string[] = [];
  csvRows: CsvVisualRow[] = [];
  rawImportErrors: CsvImportError[] = [];
  condensedErrorGroups: CondensedCsvErrorGroup[] = [];
  cellErrorMap = new Map<string, Array<CsvImportError & { palette: ErrorColorPalette; groupKey: string }>>();
  columnErrorCountMap = new Map<string, number>();

  showCsvModal = false;
  csvFilterMode: 'ALL' | 'ERRORS_ONLY' = 'ALL';
  selectedErrorGroupKey: string | null = null;
  csvSearchTerm = '';
  highlightedLine: number | null = null;
  encodingWarning = false;

  agents: Agent[] = [];
  isLoadingAgents = false;
  agentsErrorMessage = '';

  ngOnInit() {
    this.cargarAgentes();
    this.cargarCasosSinAsignar();
  }

  cargarAgentes() {
    this.isLoadingAgents = true;
    this.agentsErrorMessage = '';
    this.cdr.detectChanges();

    this.clientCaseService.getAgents().subscribe({
      next: (agents) => {
        this.agents = Array.isArray(agents) ? agents : [];
        this.isLoadingAgents = false;

        if (this.targetUserId !== null && !this.agents.some(a => a.id === this.targetUserId)) {
          this.targetUserId = null;
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar agentes:', err);
        this.isLoadingAgents = false;
        this.agentsErrorMessage =
          err.error?.message || 'No se pudo cargar la lista de agentes disponibles.';
        this.cdr.detectChanges();
      }
    });
  }

  cargarCasosSinAsignar() {
    this.isLoadingCases = true;
    this.clientCaseService.getUnassignedClientCases().subscribe({
      next: (cases) => {
        this.unassignedCases = Array.isArray(cases) ? cases : [];
        this.selectedCaseIds.clear();
        this.inspectedCase = null;
        this.addressErrorMessage = '';
        this.isLoadingCases = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar casos sin asignar:', err);
        this.isLoadingCases = false;
        this.errorMessage = err.error?.message || 'No se pudieron cargar los casos sin asignar.';
        this.cdr.detectChanges();
      }
    });
  }

  verDomicilioCaso(caseId: number) {
    this.isLoadingDetail = true;
    this.addressErrorMessage = '';
    this.inspectedCase = null;
    this.cdr.detectChanges();

    this.clientCaseService.getClientDataByCaseId(caseId).subscribe({
      next: (detail) => {
        this.inspectedCase = detail;
        this.isLoadingDetail = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoadingDetail = false;
        this.addressErrorMessage =
          err.error?.message || 'No se pudo obtener el domicilio del caso.';
        this.cdr.detectChanges();
      }
    });
  }

  onFileSelected(event: any) {
    const file: File | undefined = event.target.files?.[0];
    this.limpiarErroresCsv();

    if (file && file.name.toLowerCase().endsWith('.csv')) {
      this.selectedFile = file;
      this.errorMessage = '';
      this.successMessage = '';
      this.leerYParsearCsvLocal(file);
    } else if (file) {
      this.selectedFile = null;
      this.csvHeaders = [];
      this.csvRows = [];
      this.errorMessage = 'Selecciona un archivo válido en formato .csv.';
    }
  }

  private async leerYParsearCsvLocal(file: File) {
    try {
      const buffer = await file.arrayBuffer();
      let text = '';
      this.encodingWarning = false;

      try {
        // Validación estricta UTF-8
        text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
      } catch {
        // Si fue guardado en ANSI / Windows-1252 desde Excel, lo decodificamos para mostrarlo legible y avisamos
        text = new TextDecoder('windows-1252').decode(buffer);
        this.encodingWarning = true;
      }

      // Eliminar BOM si existe
      text = text.replace(/^\uFEFF/, '');
      const parsedLines = this.parseCsvText(text);

      if (parsedLines.length === 0) {
        this.csvHeaders = [];
        this.csvRows = [];
        return;
      }

      this.csvHeaders = parsedLines[0].map(h => h.trim());
      this.csvRows = parsedLines.slice(1).map((values, idx) => {
        const cells: Record<string, string> = {};
        this.csvHeaders.forEach((header, colIdx) => {
          cells[header] = values[colIdx] ?? '';
        });
        return {
          lineNumber: idx + 2, // Línea 1 = encabezados, Línea 2 = primer registro
          cells,
          errors: []
        };
      });

      this.cdr.detectChanges();
    } catch (e) {
      console.error('Error al previsualizar CSV local:', e);
    }
  }

  private parseCsvText(text: string): string[][] {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentField = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const nextChar = text[i + 1];

      if (inQuotes) {
        if (char === '"' && nextChar === '"') {
          currentField += '"';
          i++;
        } else if (char === '"') {
          inQuotes = false;
        } else {
          currentField += char;
        }
      } else {
        if (char === '"') {
          inQuotes = true;
        } else if (char === ',') {
          currentRow.push(currentField.trim());
          currentField = '';
        } else if (char === '\r' && nextChar === '\n') {
          currentRow.push(currentField.trim());
          if (currentRow.some(cell => cell.length > 0)) rows.push(currentRow);
          currentRow = [];
          currentField = '';
          i++;
        } else if (char === '\n' || char === '\r') {
          currentRow.push(currentField.trim());
          if (currentRow.some(cell => cell.length > 0)) rows.push(currentRow);
          currentRow = [];
          currentField = '';
        } else {
          currentField += char;
        }
      }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
      currentRow.push(currentField.trim());
      if (currentRow.some(cell => cell.length > 0)) rows.push(currentRow);
    }

    return rows;
  }

  onImportFile() {
    if (!this.selectedFile) return;

    this.isImporting = true;
    this.successMessage = '';
    this.errorMessage = '';
    this.limpiarErroresCsv();

    this.clientCaseService.importClients(this.selectedFile).subscribe({
      next: (res) => {
        this.isImporting = false;
        const errors: CsvImportError[] = res?.errors || [];

        if (errors.length > 0) {
          this.errorMessage = `Se importaron ${res.imported} registro(s), pero se detectaron ${errors.length} error(es).`;
          this.procesarErroresImportacion(errors);
          this.showCsvModal = true;
        } else {
          this.successMessage = `Se importaron ${res.imported} registro(s) correctamente.`;
          this.selectedFile = null;
          this.csvHeaders = [];
          this.csvRows = [];
          const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
          if (fileInput) fileInput.value = '';
        }

        this.cargarCasosSinAsignar();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isImporting = false;
        const backendErrors: CsvImportError[] = err.error?.data?.errors || [];
        this.errorMessage = err.error?.message || 'Error al importar el archivo en el servidor.';

        if (backendErrors.length > 0) {
          this.procesarErroresImportacion(backendErrors);
          this.showCsvModal = true;
        }
        this.cdr.detectChanges();
      }
    });
  }

  private limpiarErroresCsv() {
    this.rawImportErrors = [];
    this.condensedErrorGroups = [];
    this.cellErrorMap.clear();
    this.columnErrorCountMap.clear();
    this.selectedErrorGroupKey = null;
    this.csvFilterMode = 'ALL';
    this.highlightedLine = null;
    this.csvRows = this.csvRows.map(r => ({ ...r, errors: [] }));
  }

  private procesarErroresImportacion(errors: CsvImportError[]) {
    this.rawImportErrors = errors;
    this.cellErrorMap.clear();
    this.columnErrorCountMap.clear();

    const groupsMap = new Map<string, CondensedCsvErrorGroup>();
    const rowErrorsMap = new Map<number, Array<CsvImportError & { palette: ErrorColorPalette; groupKey: string }>>();

    errors.forEach((err) => {
      const normalizedCol = (err.column || '').trim().toLowerCase();
      const groupKey = `${normalizedCol}::${(err.reason || '').trim()}`;

      let group = groupsMap.get(groupKey);
      if (!group) {
        const palette = ERROR_PALETTES[groupsMap.size % ERROR_PALETTES.length];
        group = {
          key: groupKey,
          column: err.column,
          reason: err.reason,
          lines: [],
          count: 0,
          palette
        };
        groupsMap.set(groupKey, group);
      }

      if (!group.lines.includes(err.line)) {
        group.lines.push(err.line);
      }
      group.count++;

      const enrichedError = {
        ...err,
        palette: group.palette,
        groupKey
      };

      // Mapa por celda (line + column)
      const cellKey = `${err.line}::${normalizedCol}`;
      const existingCellErrors = this.cellErrorMap.get(cellKey) || [];
      existingCellErrors.push(enrichedError);
      this.cellErrorMap.set(cellKey, existingCellErrors);

      // Mapa por fila
      const existingRowErrors = rowErrorsMap.get(err.line) || [];
      existingRowErrors.push(enrichedError);
      rowErrorsMap.set(err.line, existingRowErrors);

      // Conteo por columna para resaltar el encabezado
      this.columnErrorCountMap.set(
        normalizedCol,
        (this.columnErrorCountMap.get(normalizedCol) || 0) + 1
      );
    });

    // Ordenar grupos de mayor a menor frecuencia
    this.condensedErrorGroups = Array.from(groupsMap.values())
      .map(g => ({ ...g, lines: g.lines.sort((a, b) => a - b) }))
      .sort((a, b) => b.count - a.count);

    // Asociar errores a las filas parseadas del CSV
    this.csvRows = this.csvRows.map(row => ({
      ...row,
      errors: rowErrorsMap.get(row.lineNumber) || []
    }));

    // Si hay filas con error, activamos por defecto el filtro de filas con error para inspección rápida
    if (this.csvRows.some(r => r.errors.length > 0)) {
      this.csvFilterMode = 'ERRORS_ONLY';
    }
  }

  get filteredCsvRows(): CsvVisualRow[] {
    return this.csvRows.filter(row => {
      if (this.selectedErrorGroupKey) {
        if (!row.errors.some(e => e.groupKey === this.selectedErrorGroupKey)) {
          return false;
        }
      } else if (this.csvFilterMode === 'ERRORS_ONLY' && row.errors.length === 0) {
        return false;
      }

      if (this.csvSearchTerm.trim()) {
        const term = this.csvSearchTerm.trim().toLowerCase();
        const matchesLine = String(row.lineNumber) === term;
        const matchesCell = Object.values(row.cells).some(val =>
          String(val).toLowerCase().includes(term)
        );
        return matchesLine || matchesCell;
      }

      return true;
    });
  }

  get totalErroneousRowsCount(): number {
    return this.csvRows.filter(r => r.errors.length > 0).length;
  }

  getCellErrors(lineNumber: number, header: string) {
    return this.cellErrorMap.get(`${lineNumber}::${header.trim().toLowerCase()}`) || [];
  }

  getColumnErrorCount(header: string): number {
    return this.columnErrorCountMap.get(header.trim().toLowerCase()) || 0;
  }

  toggleErrorGroupFilter(groupKey: string) {
    if (this.selectedErrorGroupKey === groupKey) {
      this.selectedErrorGroupKey = null;
    } else {
      this.selectedErrorGroupKey = groupKey;
      this.csvFilterMode = 'ERRORS_ONLY';
    }
  }

  abrirModalCsv() {
    this.showCsvModal = true;
  }

  cerrarModalCsv() {
    this.showCsvModal = false;
  }

  irALineaCsv(lineNumber: number, groupKey?: string) {
    if (groupKey && this.selectedErrorGroupKey && this.selectedErrorGroupKey !== groupKey) {
      this.selectedErrorGroupKey = groupKey;
    }
    this.highlightedLine = lineNumber;
    this.cdr.detectChanges();

    setTimeout(() => {
      const el = document.getElementById(`csv-row-${lineNumber}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 50);
  }

  toggleCaseSelection(caseId: number, checked: boolean) {
    if (checked) {
      this.selectedCaseIds.add(caseId);
    } else {
      this.selectedCaseIds.delete(caseId);
    }
  }

  toggleAll(checked: boolean) {
    if (checked) {
      this.unassignedCases.forEach(c => this.selectedCaseIds.add(c.id));
    } else {
      this.selectedCaseIds.clear();
    }
  }

  onAssignSelected() {
    if (this.targetUserId === null || this.selectedCaseIds.size === 0) {
      this.errorMessage = 'Selecciona un agente y al menos un caso pendiente.';
      return;
    }

    const selectedAgentId = Number(this.targetUserId);
    const selectedAgent = this.agents.find(a => a.id === selectedAgentId);

    this.isAssigning = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.clientCaseService.assignClientsToUser({
      userId: selectedAgentId,
      clientPortfolioIds: Array.from(this.selectedCaseIds)
    }).subscribe({
      next: (res) => {
        this.isAssigning = false;
        const agentLabel = selectedAgent
          ? `${selectedAgent.name} (ID: ${selectedAgent.id})`
          : `agente #${selectedAgentId}`;
        this.successMessage = `Se asignaron ${res.assigned} caso(s) a ${agentLabel}.`;
        this.targetUserId = null;
        this.cargarCasosSinAsignar();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isAssigning = false;
        this.errorMessage = err.error?.message || 'Error al asignar los casos al agente.';
        this.cdr.detectChanges();
      }
    });
  }

  volver() {
    this.router.navigate(['/admin']);
  }
}