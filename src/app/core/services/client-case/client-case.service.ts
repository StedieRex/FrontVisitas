import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../models/auth.model';
import {
  Agent,
  ClientCase,
  ClientCaseDetail,
  Office,
  ImportClientsData,
  AssignClientsRequest,
  AssignClientsData,
  HealthStatus
} from '../../models/client-case.model';

@Injectable({
  providedIn: 'root'
})
export class ClientCaseService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  // 1. GET /health (sin envoltura ApiResponse)
  checkHealth(): Observable<HealthStatus> {
    return this.http.get<HealthStatus>(`${this.apiUrl}/health`);
  }

  // 2. GET /clients/cases
  getAllClientCases(): Observable<ClientCase[]> {
    return this.http
      .get<ApiResponse<ClientCase[]>>(`${this.apiUrl}/clients/cases`)
      .pipe(map(res => res.data));
  }

  // 3. GET /clients/cases/unassigned
  getUnassignedClientCases(): Observable<ClientCase[]> {
    return this.http
      .get<ApiResponse<ClientCase[]>>(`${this.apiUrl}/clients/cases/unassigned`)
      .pipe(map(res => res.data));
  }

  // 4. GET /clients/cases/assigned/{userId}
  getAssignedClientCasesByUserId(userId: number): Observable<ClientCase[]> {
    return this.http
      .get<ApiResponse<ClientCase[]>>(`${this.apiUrl}/clients/cases/assigned/${userId}`)
      .pipe(map(res => res.data));
  }

  // 5. POST /clients/import (MultipartFile)
  importClients(file: File): Observable<ImportClientsData> {
    const formData = new FormData();
    formData.append('file', file);

    return this.http
      .post<ApiResponse<ImportClientsData>>(`${this.apiUrl}/clients/import`, formData)
      .pipe(map(res => res.data));
  }

  // 6. POST /clients/cases/assign
  assignClientsToUser(payload: AssignClientsRequest): Observable<AssignClientsData> {
    return this.http
      .post<ApiResponse<AssignClientsData>>(`${this.apiUrl}/clients/cases/assign`, payload)
      .pipe(map(res => res.data));
  }

  // 7. GET /offices
  getAllOffices(): Observable<Office[]> {
    return this.http
      .get<ApiResponse<Office[]>>(`${this.apiUrl}/offices`)
      .pipe(map(res => res.data));
  }

  // 8. GET /offices/id/{id}
  getOfficeById(id: number): Observable<Office> {
    return this.http
      .get<ApiResponse<Office>>(`${this.apiUrl}/offices/id/${id}`)
      .pipe(map(res => res.data));
  }
  getClientDataByCaseId(caseId: number): Observable<ClientCaseDetail> {
    return this.http
      .get<ApiResponse<ClientCaseDetail>>(`${this.apiUrl}/clients/cases/${caseId}`)
      .pipe(map(res => res.data));
  }

  getAgents(): Observable<Agent[]> {
    return this.http
      .get<ApiResponse<Agent[]>>(`${this.apiUrl}/agents`)
      .pipe(map(res => res.data));
  }
}