import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable, of, forkJoin, map, EMPTY, catchError, expand, toArray } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { VisitListDTO } from '../../models/visit.model';
import { ApiResponse } from '../../models/auth.model';

export interface CatalogItem {
  id: number;
  code: string;
  description: string;
}

export interface CatalogsData {
  actionCodes: CatalogItem[];
  visitResults: CatalogItem[];
  noPaymentReasons: CatalogItem[];
  addressTypes: CatalogItem[];
  portfolios: CatalogItem[];
}

export interface CreateVisitRequest {
  caseId: number;
  comments: string;
  propertyDescription: string;
  isOperating: 'SI' | 'NO' | 'NO_APLICA';
  resultId: number;
  actionCodeId: number;
  noPaymentReasonId?: number | null;
  attendedBy?: string | null;
  kinship?: string | null;
  businessActivity?: string | null;
  latitude: number;
  longitude: number;
  addressTypeId: number;
  additionalContactName?: string | null;
  additionalContactPhone?: string | null;
  additionalContactEmail?: string | null;
  promiseAmount?: number | null;
  promiseDate?: string | null;
}

export interface CreateVisitData {
  visitId: number;
  promiseId?: number;
}

export interface VisitCatalogSummary {
  code: string;
  description: string;
}

export interface VisitPhotoDTO {
  id: number;
  originalName: string;
  mimeType: string;
  size: number;
}

export interface VisitDetailDTO {
  id: number;
  caseId: number | null;
  clientId: number;
  visitedAt: string;
  attendedBy: string | null;
  kinship: string | null;
  comments: string;
  propertyDescription: string;
  businessActivity: string | null;
  isOperating: 'SI' | 'NO' | 'NO_APLICA';
  createdBy: number;
  actionCode?: VisitCatalogSummary | null;
  result?: VisitCatalogSummary | null;
  noPaymentReason?: VisitCatalogSummary | null;
  promiseAmount?: number | null;
  promiseDate?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  addressType?: VisitCatalogSummary | null;
  additionalContactName?: string | null;
  additionalContactPhone?: string | null;
  additionalContactEmail?: string | null;
  photos?: VisitPhotoDTO[] | null;
}

@Injectable({
  providedIn: 'root'
})
export class VisitService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;

  // ==========================================
  // 1. ENDPOINTS DE VISITAS (/visitas)
  // ==========================================
  getVisits(): Observable<VisitListDTO[]> {
    return this.http.get<VisitListDTO[]>(`${this.baseUrl}/visitas`);
  }

  getAdminVisits(): Observable<VisitListDTO[]> {
    return this.getVisits();
  }

  updateVisit(id: number | string, visit: Partial<VisitListDTO>): Observable<VisitListDTO> {
    return this.http.put<VisitListDTO>(`${this.baseUrl}/visitas/${id}`, visit);
  }

  deleteVisit(id: number | string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/visitas/${id}`);
  }

  uploadPhoto(visitId: number | string, file: File): Observable<any> {
    // Simulación de subida de fotografía para json-server
    return of({ success: true, message: 'Fotografía adjuntada correctamente' });
  }

  // ==========================================
  // 2. ENDPOINTS DE CLIENTES (/clientes)
  // ==========================================
  getClients(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/clientes`);
  }

  getClientsByAgent(agentId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/clientes?agentId=${agentId}`);
  }

  assignClientWithAuditData(clientData: any): Observable<any> {
    if (clientData.id) {
      return this.http.put(`${this.baseUrl}/clientes/${clientData.id}`, clientData);
    }
    return this.http.post(`${this.baseUrl}/clientes`, clientData);
  }

  // ==========================================
  // 3. ENDPOINTS DE USUARIOS Y AGENTES (/users)
  // ==========================================
  getAgents(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/users?role=AGENTE`);
  }

  // ==========================================
  // 4. ENDPOINTS DE CATÁLOGOS (/catalogos)
  // ==========================================
  getCatalogs(): Observable<CatalogsData> {
    const actionCodes$ = this.http.get<ApiResponse<CatalogItem[]>>(`${this.baseUrl}/action-codes`);
    const visitResults$ = this.http.get<ApiResponse<CatalogItem[]>>(`${this.baseUrl}/visit-results`);
    const noPaymentReasons$ = this.http.get<ApiResponse<CatalogItem[]>>(`${this.baseUrl}/no-payment-reasons`);
    const addressTypes$ = this.http.get<ApiResponse<CatalogItem[]>>(`${this.baseUrl}/address-types`);
    const portfolios$ = this.http.get<ApiResponse<CatalogItem[]>>(`${this.baseUrl}/portfolios`);

    return forkJoin([
      actionCodes$,
      visitResults$,
      noPaymentReasons$,
      addressTypes$,
      portfolios$
    ]).pipe(
      map(([acRes, vrRes, npRes, atRes, pRes]) => ({
        actionCodes: acRes.data,
        visitResults: vrRes.data,
        noPaymentReasons: npRes.data,
        addressTypes: atRes.data,
        portfolios: pRes.data
      }))
    );
  }

  createVisit(payload: CreateVisitRequest, photos: File[]): Observable<CreateVisitData> {
    const formData = new FormData();

    const visitBlob = new Blob([JSON.stringify(payload)], {
      type: 'application/json'
    });
    formData.append('visit', visitBlob);

    photos.forEach((photo) => {
      formData.append('photos', photo, photo.name);
    });

    return this.http
      .post<ApiResponse<CreateVisitData>>(`${this.baseUrl}/visits`, formData)
      .pipe(map(res => res.data));
  }

  // GET /visits/id/{id}
  getVisitById(id: number): Observable<VisitDetailDTO> {
    return this.http
      .get<ApiResponse<VisitDetailDTO>>(`${this.baseUrl}/visits/id/${id}`)
      .pipe(map(res => res.data));
  }

  getVisitPhoto(photoId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/visits/photos/${photoId}`, {
      responseType: 'blob'
    });
  }

  // Recorre secuencialmente los IDs 1..n hasta encontrar el primer 404
  getSequentialVisits(maxLimit = 200): Observable<VisitDetailDTO[]> {
    let currentId = 1;

    return this.getVisitById(currentId).pipe(
      catchError(() => EMPTY),
      expand(() => {
        currentId++;
        if (currentId > maxLimit) {
          return EMPTY;
        }
        return this.getVisitById(currentId).pipe(
          catchError(() => EMPTY)
        );
      }),
      toArray()
    );
  }

  exportVisitsByDate(date: string): Observable<HttpResponse<Blob>> {
    return this.http.get(
      `${this.baseUrl}/visits/export/date/${encodeURIComponent(date)}`,
      {
        responseType: 'blob',
        observe: 'response'
      }
    );
  }
}