import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { provideHttpClient, withInterceptors, withXsrfConfiguration } from '@angular/common/http';
import { RouteReuseStrategy, provideRouter, withRouterConfig } from '@angular/router';
import { ReusoPorTemporada } from './core/temporada-ruta';
import { routes } from './app.routes';
import { AuthService } from './core/auth.service';
import { authInterceptor } from './core/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    // Las pestañas de una temporada (rutas hijas) heredan el :temporada y los datos de la ruta padre.
    provideRouter(routes, withRouterConfig({ paramsInheritanceStrategy: 'always' })),
    { provide: RouteReuseStrategy, useClass: ReusoPorTemporada },
    provideHttpClient(
      withInterceptors([authInterceptor]),
      // Nombres que usa Spring Security (CookieCsrfTokenRepository): cookie XSRF-TOKEN, cabecera X-XSRF-TOKEN.
      withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' }),
    ),
    // Antes de la primera navegación se sabe si hay sesión, así los guards no redirigen de más.
    provideAppInitializer(() => inject(AuthService).restore()),
  ],
};
