import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../../services/auth/auth';

export const authGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const token = authService.getToken();
  if (!token) {
    router.navigate(['/login']);
    return false;
  }

  const validarRol = (): boolean => {
    const expectedRole = route.data?.['role'];
    const userRole = authService.getRole();

    if (expectedRole && userRole !== expectedRole) {
      if (userRole === 'USER') {
        router.navigate(['/agente']);
      } else if (userRole === 'ADMIN' || userRole === 'SUPERADMIN') {
        router.navigate(['/admin']);
      } else {
        router.navigate(['/login']);
      }
      return false;
    }
    return true;
  };

  // Si el accessToken ya expiró, intentamos renovarlo con la cookie refresh_token
  if (authService.isTokenExpired(token)) {
    return authService.refreshToken().pipe(
      map(() => validarRol()),
      catchError(() => {
        authService.limpiarSesionLocal();
        router.navigate(['/login']);
        return of(false);
      })
    );
  }

  return validarRol();
};