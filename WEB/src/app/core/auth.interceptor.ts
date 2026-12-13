import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Si la sesión caduca en el servidor, cualquier 401 lleva de vuelta al login. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return next(req).pipe(
    catchError((err: unknown) => {
      const isAuthCall = req.url.includes('/api/v1/auth/');
      if (err instanceof HttpErrorResponse && err.status === 401 && !isAuthCall && auth.user()) {
        auth.expired();
        router.navigate(['/login'], { queryParams: { caducada: 1 } });
      }
      return throwError(() => err);
    }),
  );
};
