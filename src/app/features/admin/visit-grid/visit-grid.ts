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
        this.filteredVisits = enriched;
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
      if (this.endDate && visitTime > new Date(this.endDate + 'T23:59:59').getTime()) {
        return false;
      }
      return true;
    });
  }

  limpiarFiltros() {
    this.startDate = '';
    this.endDate = '';
    this.filteredVisits = this.visits;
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