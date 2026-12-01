import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ClientCaseService } from '../../../core/services/client-case/client-case.service';
import { ClientCase } from '../../../core/models/client-case.model';

@Component({
  selector: 'app-agent-assignment',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './agent-assignment.html'
})
export class AgentAssignment implements OnInit {
  private clientCaseService = inject(ClientCaseService);
  private router = inject(Router);

  selectedFile: File | null = null;
  unassignedCases: ClientCase[] = [];
  selectedCaseIds: Set<number> = new Set<number>();
  targetUserId: number | null = null;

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
        this.unassignedCases = cases;
        this.selectedCaseIds.clear();
        this.isLoadingCases = false;
      },
      error: (err) => {
        console.error('Error al cargar casos sin asignar:', err);
        this.isLoadingCases = false;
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
      }
    });
  }

  volver() {
    this.router.navigate(['/admin']);
  }
}