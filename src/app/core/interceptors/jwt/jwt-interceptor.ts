import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { AuthService } from '../../services/auth/auth';

let isRefreshing = false;
const refreshTokenSubject = new BehaviorSubject<string | null>(null);

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const token = authService.getToken();

  const addToken = (request: typeof req, accessToken: string | null) => {
    let cloned = request.clone({
      withCredentials: true
    });

    if (accessToken) {
      cloned = cloned.clone({
        setHeaders: {
          Authorization: `Bearer ${accessToken}`
        }
      });
    }
    return cloned;
  };

  return next(addToken(req, token)).pipe(
    catchError((error: HttpErrorResponse) => {
      const isAuthEndpoint =
        req.url.includes('/auth/login') ||
        req.url.includes('/auth/refresh') ||
        req.url.includes('/auth/logout');

      if (error.status === 401 && !isAuthEndpoint && token) {
        if (!isRefreshing) {
          isRefreshing = true;
          refreshTokenSubject.next(null);

          return authService.refreshToken().pipe(
            switchMap((newToken) => {
              isRefreshing = false;
              refreshTokenSubject.next(newToken);
              return next(addToken(req, newToken));
            }),
            catchError((refreshErr) => {
              isRefreshing = false;
              authService.limpiarSesionLocal();
              router.navigate(['/login']);
              return throwError(() => refreshErr);
            })
          );
        }

        // Si ya hay un refresh en curso, esperamos el nuevo token y reintentamos
        return refreshTokenSubject.pipe(
          filter((newToken): newToken is string => newToken !== null),
          take(1),
          switchMap((newToken) => next(addToken(req, newToken)))
        );
      }

      return throwError(() => error);
    })
  );
};