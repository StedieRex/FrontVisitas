import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { VisitService, VisitDetailDTO, VisitPhotoDTO } from '../../../core/services/visit/visit';
import { ClientCaseService } from '../../../core/services/client-case/client-case.service';
import { ClientCaseDetail } from '../../../core/models/client-case.model';

export interface VisitPhotoView {
  meta: VisitPhotoDTO;
  objectUrl: string | null;
  safeUrl: SafeUrl | null;
  isLoading: boolean;
  errorMessage: string;
}

@Component({
  selector: 'app-visit-detail',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './visit-detail.html',
  styleUrl: './visit-detail.scss'
})
export class VisitDetail implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private visitService = inject(VisitService);
  private clientCaseService = inject(ClientCaseService);
  private sanitizer = inject(DomSanitizer);
  private cdr = inject(ChangeDetectorRef);

  private isDestroyed = false;

  visit: VisitDetailDTO | null = null;
  caseDetail: ClientCaseDetail | null = null;
  photoViews: VisitPhotoView[] = [];
  selectedPhoto: VisitPhotoView | null = null;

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

  ngOnDestroy() {
    this.isDestroyed = true;
    this.limpiarFotos();
  }

  cargarDetalle(id: number) {
    this.isLoading = true;
    this.errorMessage = '';
    this.caseDetail = null;
    this.limpiarFotos();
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
              // Si el caso o domicilio no están disponibles, se conserva el detalle de la visita
            }
          });
        }

        if (data.photos && data.photos.length > 0) {
          this.cargarFotos(data.photos);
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

  private cargarFotos(photos: VisitPhotoDTO[]) {
    this.photoViews = photos.map((meta) => ({
      meta,
      objectUrl: null,
      safeUrl: null,
      isLoading: true,
      errorMessage: ''
    }));
    this.cdr.detectChanges();

    this.photoViews.forEach((photoView) => {
      this.visitService.getVisitPhoto(photoView.meta.id).subscribe({
        next: (blob) => {
          if (this.isDestroyed || !this.photoViews.includes(photoView)) {
            return;
          }
          const objectUrl = URL.createObjectURL(blob);
          photoView.objectUrl = objectUrl;
          photoView.safeUrl = this.sanitizer.bypassSecurityTrustUrl(objectUrl);
          photoView.isLoading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          const fallback = this.getDefaultPhotoError(err.status, photoView.meta.id);
          this.extraerMensajeErrorBlob(err, fallback).then((message) => {
            if (this.isDestroyed || !this.photoViews.includes(photoView)) {
              return;
            }
            photoView.isLoading = false;
            photoView.errorMessage = message;
            this.cdr.detectChanges();
          });
        }
      });
    });
  }

  private getDefaultPhotoError(status: number, photoId: number): string {
    switch (status) {
      case 401:
        return 'No autenticado para consultar la fotografía.';
      case 403:
        return 'No tiene permisos para consultar esta fotografía.';
      case 404:
        return `No existe la fotografía con id: ${photoId}`;
      case 500:
        return 'No se pudo leer la fotografía en el almacenamiento del servidor.';
      default:
        return 'No se pudo descargar la fotografía.';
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

  private limpiarFotos() {
    this.selectedPhoto = null;
    this.photoViews.forEach((p) => {
      if (p.objectUrl) {
        URL.revokeObjectURL(p.objectUrl);
      }
    });
    this.photoViews = [];
  }

  get hasAdditionalContact(): boolean {
    if (!this.visit) return false;
    return Boolean(
      this.visit.additionalContactName ||
      this.visit.additionalContactPhone ||
      this.visit.additionalContactEmail
    );
  }

  getGoogleMapsUrl(lat: number, lng: number): string {
    return `https://www.google.com/maps?q=${lat},${lng}`;
  }

  formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  abrirModalFoto(photo: VisitPhotoView) {
    if (photo.safeUrl) {
      this.selectedPhoto = photo;
      this.cdr.detectChanges();
    }
  }

  cerrarModalFoto() {
    this.selectedPhoto = null;
    this.cdr.detectChanges();
  }

  volver() {
    this.router.navigate(['/admin']);
  }
}