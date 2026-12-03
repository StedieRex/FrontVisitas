import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ClientCaseService } from '../../../core/services/client-case/client-case.service';
import { ClientCase, ClientCaseDetail } from '../../../core/models/client-case.model';

@Component({
  selector: 'app-agent-assignment',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './agent-assignment.html'
})
export class AgentAssignment implements OnInit {
  private clientCaseService = inject(ClientCaseService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  selectedFile: File | null = null;
  unassignedCases: ClientCase[] = [];
  selectedCaseIds = new Set<number>();
  targetUserId: number | null = null;

  // Estado para la sección de solo lectura "Domicilio registrado"
  inspectedCase: ClientCaseDetail | null = null;
  isLoadingDetail = false;
  addressErrorMessage = '';

  isImporting = false;
  isAssigning = false;
  isLoadingCases = false;
  successMessage = '';
  errorMessage = '';
  importErrors: any[] = [];

  ngOnInit() {
    this.cargarCasosSinAsignar();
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
        if (err.status === 404) {
          this.addressErrorMessage = err.error?.message || 'El cliente seleccionado no tiene un domicilio registrado.';
        } else if (err.status === 403) {
          this.addressErrorMessage = err.error?.message || 'No tiene permisos para consultar este caso.';
        } else {
          this.addressErrorMessage = 'No se pudo obtener el domicilio del caso.';
        }
        this.cdr.detectChanges();
      }
    });
  }

  onFileSelected(event: any) {
    const file: File | undefined = event.target.files?.[0];
    if (file && (file.name.endsWith('.csv') || file.name.endsWith('.xlsx') || file.name.endsWith('.xls'))) {
      this.selectedFile = file;
      this.errorMessage = '';
    } else {
      this.selectedFile = null;
      this.errorMessage = 'Selecciona un archivo válido en formato .csv, .xlsx o .xls.';
    }
  }

  onImportFile() {
    if (!this.selectedFile) return;

    this.isImporting = true;
    this.successMessage = '';
    this.errorMessage = '';
    this.importErrors = [];

    this.clientCaseService.importClients(this.selectedFile).subscribe({
      next: (res) => {
        this.isImporting = false;
        this.successMessage = `Se importaron ${res.imported} registro(s) correctamente.`;
        this.importErrors = res.errors || [];
        this.selectedFile = null;
        const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
        if (fileInput) fileInput.value = '';
        this.cargarCasosSinAsignar();
      },
      error: (err) => {
        this.isImporting = false;
        this.errorMessage = err.error?.message || 'Error al importar el archivo en el servidor.';
        this.cdr.detectChanges();
      }
    });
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
    if (!this.targetUserId || this.selectedCaseIds.size === 0) {
      this.errorMessage = 'Ingresa el ID del agente y selecciona al menos un caso pendiente.';
      return;
    }

    this.isAssigning = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.clientCaseService.assignClientsToUser({
      userId: Number(this.targetUserId),
      clientPortfolioIds: Array.from(this.selectedCaseIds)
    }).subscribe({
      next: (res) => {
        this.isAssigning = false;
        this.successMessage = `Se asignaron ${res.assigned} caso(s) al agente #${this.targetUserId}.`;
        this.targetUserId = null;
        this.cargarCasosSinAsignar();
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