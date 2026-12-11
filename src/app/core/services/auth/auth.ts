import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap, map, catchError, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthRequest, ApiResponse, AuthData } from '../../models/auth.model';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;
  private refreshTimer: any = null;

  constructor() {
    // Si el usuario recarga la página con una sesión activa, reactivamos el temporizador
    const existingToken = this.getToken();
    if (existingToken && !this.isTokenExpired(existingToken)) {
      this.programarRefresh(existingToken);
    }
  }

  login(credentials: AuthRequest): Observable<AuthData> {
    return this.http.post<ApiResponse<AuthData>>(`${this.apiUrl}/auth/login`, credentials).pipe(
      map(response => response.data),
      tap((authData: AuthData) => {
        if (authData && authData.accessToken) {
          localStorage.setItem('token', authData.accessToken);
          localStorage.setItem('role', authData.user.role);
          localStorage.setItem('userId', authData.user.id.toString());
          localStorage.setItem('userName', authData.user.name);
          this.programarRefresh(authData.accessToken, authData.expiresIn);
        }
      })
    );
  }

  refreshToken(): Observable<string> {
    return this.http
      .post<ApiResponse<{ accessToken: string; expiresIn: number; tokenType: string }>>(
        `${this.apiUrl}/auth/refresh`,
        {}
      )
      .pipe(
        map(res => res.data),
        tap(data => {
          if (data?.accessToken) {
            localStorage.setItem('token', data.accessToken);
            this.programarRefresh(data.accessToken, data.expiresIn);
          }
        }),
        map(data => data.accessToken)
      );
  }

  private programarRefresh(token: string, fallbackExpiresInSeconds = 900): void {
    this.detenerTemporizador();

    let msParaExpirar = fallbackExpiresInSeconds * 1000;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (payload.exp) {
        msParaExpirar = payload.exp * 1000 - Date.now();
      }
    } catch {
      // Si no se puede decodificar, usa fallbackExpiresInSeconds
    }

    // Renovamos 60 segundos antes de que expire (mínimo 5 segundos para evitar bucles)
    const delayMs = Math.max(msParaExpirar - 60_000, 5_000);

    this.refreshTimer = setTimeout(() => {
      if (this.getToken()) {
        this.refreshToken().subscribe({
          error: (err) => console.warn('No se pudo renovar el token preventivamente:', err)
        });
      }
    }, delayMs);
  }

  private detenerTemporizador(): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  isTokenExpired(token: string | null = this.getToken()): boolean {
    if (!token) return true;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (!payload.exp) return false;
      // Margen de 10 segundos para evitar desfase de reloj con el servidor
      return Date.now() >= (payload.exp - 10) * 1000;
    } catch {
      return true;
    }
  }

  getToken(): string | null {
    return localStorage.getItem('token');
  }

  getRole(): string | null {
    return localStorage.getItem('role');
  }

  getUserId(): number | null {
    const id = localStorage.getItem('userId');
    return id ? Number(id) : null;
  }

  isAuthenticated(): boolean {
    return !!this.getToken();
  }

  logout(): Observable<any> {
    this.detenerTemporizador();
    return this.http.post<ApiResponse<any>>(`${this.apiUrl}/auth/logout`, {}).pipe(
      tap(() => this.limpiarSesionLocal()),
      catchError((err) => {
        console.error('Error al notificar el cierre de sesión al servidor', err);
        this.limpiarSesionLocal();
        return of(null);
      })
    );
  }

  limpiarSesionLocal(): void {
    this.detenerTemporizador();
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    localStorage.removeItem('userId');
    localStorage.removeItem('userName');
  }
}