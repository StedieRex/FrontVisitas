import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, forkJoin, map } from 'rxjs';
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
  promiseAmount?: number | null;
  promisedDate?: string | null;
}

export interface CreateVisitData {
  visitId: number;
  promiseId?: number;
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

  getVisitById(id: number | string): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/visitas/${id}`);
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

  createVisit(payload: CreateVisitRequest): Observable<CreateVisitData> {
    return this.http
      .post<ApiResponse<CreateVisitData>>(`${this.baseUrl}/visits`, payload)
      .pipe(map(res => res.data));
  }
}