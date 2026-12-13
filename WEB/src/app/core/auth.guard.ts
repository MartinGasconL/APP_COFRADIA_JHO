import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Cualquier usuario con sesión. Sin sesión, al login (recordando a dónde quería ir). */
export const authGuard: CanActivateFn = (_route, state) =>
  inject(AuthService).user()
    ? true
    : inject(Router).createUrlTree(['/login'], { queryParams: state.url && state.url !== '/' ? { volver: state.url } : {} });

/** Solo administradores. Un socio que llegue por enlace va al repertorio. */
export const adminGuard: CanActivateFn = () =>
  inject(AuthService).isAdmin() ? true : inject(Router).createUrlTree(['/repertorio']);
