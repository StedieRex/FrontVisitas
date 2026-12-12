import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { VisitService, VisitDetailDTO } from '../../../core/services/visit/visit';
import { ClientCaseService } from '../../../core/services/client-case/client-case.service';
import { ClientCaseDetail } from '../../../core/models/client-case.model';

@Component({
  selector: 'app-visit-detail',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './visit-detail.html',
  styleUrl: './visit-detail.scss'
})
export class VisitDetail implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private visitService = inject(VisitService);
  private clientCaseService = inject(ClientCaseService);
  private cdr = inject(ChangeDetectorRef);

  visit: VisitDetailDTO | null = null;
  caseDetail: ClientCaseDetail | null = null;
  isLoading = true;
  errorMessage = '';

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.cargarDetalle(Number(id));
    } else {
      this.isLoading = false;
      this.errorMessage = 'Identificador de visita no válido.';
    }
  }

  cargarDetalle(id: number) {
    this.isLoading = true;
    this.errorMessage = '';
    this.cdr.detectChanges();

    this.visitService.getVisitById(id).subscribe({
      next: (data) => {
        this.visit = data;
        this.isLoading = false;
        this.cdr.detectChanges();

        if (data.caseId) {
          this.clientCaseService.getClientDataByCaseId(data.caseId).subscribe({
            next: (caseData) => {
              this.caseDetail = caseData;
              this.cdr.detectChanges();
            },
            error: () => {
              // Si el caso o domicilio no existen, la vista sigue mostrando los datos de la visita
            }
          });
        }
      },
      error: (err) => {
        console.error('Error al cargar los detalles de la visita:', err);
        this.isLoading = false;
        if (err.status === 403) {
          this.errorMessage = err.error?.message || 'No tiene permisos para consultar esta visita.';
        } else if (err.status === 404) {
          this.errorMessage = err.error?.message || `No existe la visita con id: ${id}`;
        } else {
          this.errorMessage = 'No se pudo cargar la información de la visita.';
        }
        this.cdr.detectChanges();
      }
    });
  }

  volver() {
    this.router.navigate(['/admin']);
  }
}