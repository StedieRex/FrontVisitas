import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, catchError, of } from 'rxjs';
import { VisitService, VisitDetailDTO } from '../../../core/services/visit/visit';
import { ClientCaseService } from '../../../core/services/client-case/client-case.service';
import { AuthService } from '../../../core/services/auth/auth';

export interface VisitGridRow extends VisitDetailDTO {
  clientName?: string;
  clientNumber?: string;
  portfolioCode?: string;
}

@Component({
  selector: 'app-visit-grid',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './visit-grid.html',
  styleUrl: './visit-grid.scss'
})
export class VisitGrid implements OnInit {
  private visitService = inject(VisitService);
  private clientCaseService = inject(ClientCaseService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  visits: VisitGridRow[] = [];
  filteredVisits: VisitGridRow[] = [];

  isLoading = true;
  startDate = '';
  endDate = '';

  // Estado para la exportación diaria a Excel (.xlsx)
  exportDate = this.getLocalTodayIso();
  isExporting = false;
  exportSuccessMessage = '';
  exportErrorMessage = '';

  ngOnInit() {
    this.cargarVisitas();
  }

  cargarVisitas() {
    this.isLoading = true;
    this.cdr.detectChanges();

    forkJoin({
      visits: this.visitService.getSequentialVisits(),
      cases: this.clientCaseService.getAllClientCases().pipe(catchError(() => of([])))
    }).subscribe({
      next: ({ visits, cases }) => {
        const casesById = new Map(cases.map(c => [c.id, c]));

        const enriched = visits
          .map((v): VisitGridRow => {
            const matchedCase = v.caseId ? casesById.get(v.caseId) : undefined;
            return {
              ...v,
              clientName: matchedCase?.clientName,
              clientNumber: matchedCase?.clientNumber,
              portfolioCode: matchedCase?.portfolioCode
            };
          })
          .sort((a, b) => b.id - a.id);

        this.visits = enriched;
        this.aplicarFiltros();
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar historial de visitas:', err);
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  aplicarFiltros() {
    this.filteredVisits = this.visits.filter(v => {
      if (!v.visitedAt) return !this.startDate && !this.endDate;
      const visitTime = new Date(v.visitedAt).getTime();

      if (this.startDate && visitTime < new Date(this.startDate + 'T00:00:00').getTime()) {
        return false;
      }
      if (this.endDate && visitTime > new Date(this.endDate + 'T23:59:59.999').getTime()) {
        return false;
      }
      return true;
    });

    // Si el filtro corresponde a un único día, lo sincronizamos con la fecha de exportación
    if (this.startDate && (!this.endDate || this.startDate === this.endDate)) {
      this.exportDate = this.startDate;
    } else if (!this.startDate && this.endDate) {
      this.exportDate = this.endDate;
    }
  }

  limpiarFiltros() {
    this.startDate = '';
    this.endDate = '';
    this.filteredVisits = this.visits;
    this.exportSuccessMessage = '';
    this.exportErrorMessage = '';
  }

  exportarExcel() {
    this.exportSuccessMessage = '';
    this.exportErrorMessage = '';

    const date = (this.exportDate || '').trim();
    if (!this.isValidIsoDate(date)) {
      this.exportErrorMessage = 'Selecciona una fecha válida en formato YYYY-MM-DD.';
      this.cdr.detectChanges();
      return;
    }

    this.isExporting = true;
    this.cdr.detectChanges();

    this.visitService.exportVisitsByDate(date).subscribe({
      next: (response) => {
        this.isExporting = false;
        const blob = response.body;

        if (!blob) {
          this.exportErrorMessage = 'El servidor no devolvió el contenido del archivo Excel.';
          this.cdr.detectChanges();
          return;
        }

        const filename = this.extraerNombreArchivo(
          response.headers.get('Content-Disposition'),
          date
        );

        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();

        // Pequeña espera para no cancelar la descarga en navegadores como Safari o Firefox
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

        this.exportSuccessMessage = `Archivo "${filename}" descargado correctamente.`;
        this.cdr.detectChanges();

        setTimeout(() => {
          this.exportSuccessMessage = '';
          this.cdr.detectChanges();
        }, 5000);
      },
      error: (err) => {
        const fallback = this.getDefaultExportError(err.status);
        this.extraerMensajeErrorBlob(err, fallback).then((message) => {
          this.isExporting = false;
          this.exportErrorMessage = message;
          this.cdr.detectChanges();
        });
      }
    });
  }

  private extraerNombreArchivo(contentDisposition: string | null, date: string): string {
    if (contentDisposition) {
      const match = contentDisposition.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)/i);
      if (match?.[1]) {
        return decodeURIComponent(match[1].replace(/"/g, '').trim());
      }
    }
    return `visitas_${date}.xlsx`;
  }

  private getDefaultExportError(status: number): string {
    switch (status) {
      case 400:
        return "El parámetro 'date' debe ser de tipo LocalDate";
      case 401:
        return 'No autenticado';
      case 403:
        return 'No tiene permisos para exportar visitas';
      default:
        return 'No se pudo generar el archivo Excel para la fecha seleccionada.';
    }
  }

  private async extraerMensajeErrorBlob(err: any, fallback: string): Promise<string> {
    if (err?.error instanceof Blob) {
      try {
        const text = await err.error.text();
        const parsed = JSON.parse(text);
        return parsed?.message || fallback;
      } catch {
        return fallback;
      }
    }
    return err?.error?.message || fallback;
  }

  private getLocalTodayIso(): string {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  private isValidIsoDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }
    const [year, month, day] = value.split('-').map(Number);
    const parsed = new Date(year, month - 1, day);
    return (
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    );
  }

  verDetalle(id: number | undefined) {
    if (id) {
      this.router.navigate(['/admin/visita', id]);
    }
  }

  irAAsignacion() {
    this.router.navigate(['/admin/asignacion']);
  }

  logout() {
    this.authService.logout().subscribe(() => {
      this.router.navigate(['/login']);
    });
  }
}