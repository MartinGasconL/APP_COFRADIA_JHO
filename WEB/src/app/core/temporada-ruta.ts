import { inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  BaseRouteReuseStrategy,
  CanActivateFn,
  Router,
} from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { TemporadaService } from '../temporada.service';

/** /temporadas/actual/… lleva a la dirección de la temporada en curso; si no hay ninguna, al listado. */
export const temporadaActualGuard: CanActivateFn = (route, state) => {
  if (route.paramMap.get('temporada') !== 'actual') return true;
  const router = inject(Router);
  return inject(TemporadaService)
    .detalle('actual')
    .pipe(
      map((t) => router.parseUrl(state.url.replace('/temporadas/actual', `/temporadas/${t.id}`))),
      catchError(() => of(router.parseUrl('/administracion/temporadas'))),
    );
};

/** Al pasar de una temporada a otra se crean de nuevo las páginas, en vez de quedarse con los datos de la anterior. */
export class ReusoPorTemporada extends BaseRouteReuseStrategy {
  override shouldReuseRoute(futura: ActivatedRouteSnapshot, actual: ActivatedRouteSnapshot) {
    return (
      super.shouldReuseRoute(futura, actual) &&
      futura.params['temporada'] === actual.params['temporada']
    );
  }
}
