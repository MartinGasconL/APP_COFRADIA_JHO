import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from './core/auth.service';
import { Login } from './pages/login';
import { Shell } from './layout/shell';
import { Repertorio } from './pages/repertorio';
import { adminGuard, authGuard } from './core/auth.guard';
import { temporadaActualGuard } from './core/temporada-ruta';

export const routes: Routes = [
  { path: '', pathMatch: 'full', title: 'Jesús en el Huerto de los Olivos · San Mateo de Gállego', loadComponent: () => import('./pages/landing').then(m => m.Landing) },
  { path: 'login', component: Login },
  {
    path: '', component: Shell, canActivate: [authGuard], children: [
      // El administrador empieza en la bienvenida; un socio, en su repertorio.
      { path: 'socios', pathMatch: 'full', redirectTo: () => (inject(AuthService).isAdmin() ? 'inicio' : 'repertorio') },
      { path: 'inicio', loadComponent: () => import('./pages/inicio').then(m => m.Inicio), canActivate: [adminGuard] },
      { path: 'administracion/configuracion', pathMatch: 'full', redirectTo: 'administracion/configuracion/catalogo' },
      { path: 'administracion/configuracion/catalogo', loadComponent: () => import('./pages/catalogos').then(m => m.Catalogos), canActivate: [adminGuard] },
      { path: 'repertorio', component: Repertorio },
      { path: 'repertorio/:id', loadComponent: () => import('./pages/cancion').then(m => m.Cancion) },
      { path: 'cuenta', loadComponent: () => import('./pages/cuenta').then(m => m.Cuenta) },
      { path: 'administracion/socios', data: { kind: 'socios' }, loadComponent: () => import('./pages/admin-list').then(m => m.AdminList), canActivate: [adminGuard] },
      { path: 'administracion/socios/nuevo', data: { kind: 'socios' }, loadComponent: () => import('./pages/admin-form').then(m => m.AdminForm), canActivate: [adminGuard] },
      { path: 'administracion/socios/:id', data: { kind: 'socios' }, loadComponent: () => import('./pages/admin-form').then(m => m.AdminForm), canActivate: [adminGuard] },
      { path: 'administracion/material/inventario', loadComponent: () => import('./pages/inventario').then(m => m.Inventario), canActivate: [adminGuard] },
      { path: 'administracion/material/inventario/nuevo', data: { kind: 'materiales' }, loadComponent: () => import('./pages/admin-form').then(m => m.AdminForm), canActivate: [adminGuard] },
      { path: 'administracion/material/inventario/:id', data: { kind: 'materiales' }, loadComponent: () => import('./pages/admin-form').then(m => m.AdminForm), canActivate: [adminGuard] },
      // Los préstamos son de una temporada: la lista está en su pestaña (la antigua dirección lleva a la actual).
      { path: 'administracion/material/prestamos', pathMatch: 'full', redirectTo: 'administracion/temporadas/actual/prestamos' },
      { path: 'administracion/material/prestamos/nuevo', data: { kind: 'prestamos' }, loadComponent: () => import('./pages/admin-form').then(m => m.AdminForm), canActivate: [adminGuard] },
      { path: 'administracion/material/prestamos/:id', data: { kind: 'prestamos' }, loadComponent: () => import('./pages/admin-form').then(m => m.AdminForm), canActivate: [adminGuard] },
      { path: 'administracion', pathMatch: 'full', redirectTo: 'administracion/canciones' },
      { path: 'administracion/temporadas', loadComponent: () => import('./pages/temporadas-historico').then(m => m.TemporadasHistorico), canActivate: [adminGuard] },
      { path: 'administracion/temporadas/nueva', loadComponent: () => import('./pages/temporada-form').then(m => m.TemporadaForm), canActivate: [adminGuard] },
      {
        path: 'administracion/temporadas/:temporada', data: { embebido: true }, canActivate: [adminGuard, temporadaActualGuard],
        loadComponent: () => import('./pages/temporada-detalle').then(m => m.TemporadaDetalle),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'prestamos' },
          { path: 'prestamos', data: { kind: 'prestamos' }, loadComponent: () => import('./pages/admin-list').then(m => m.AdminList) },
          { path: 'socios', data: { kind: 'socios' }, loadComponent: () => import('./pages/admin-list').then(m => m.AdminList) },
          { path: 'ensayos', data: { tipo: 'asistencia' }, loadComponent: () => import('./pages/ensayos-matriz').then(m => m.EnsayosMatriz) },
          { path: 'canciones', data: { tipo: 'canciones' }, loadComponent: () => import('./pages/ensayos-matriz').then(m => m.EnsayosMatriz) },
          { path: 'gastos', loadComponent: () => import('./pages/gastos').then(m => m.Gastos) },
          { path: 'notas', loadComponent: () => import('./pages/notas-temporada').then(m => m.NotasTemporada) },
          { path: 'configuracion', loadComponent: () => import('./pages/temporada-form').then(m => m.TemporadaForm) },
        ],
      },
      { path: 'administracion/canciones', loadComponent: () => import('./pages/canciones-admin').then(m => m.CancionesAdmin), canActivate: [adminGuard] },
      { path: 'administracion/canciones/nueva', loadComponent: () => import('./pages/cancion-form').then(m => m.CancionForm), canActivate: [adminGuard] },
      { path: 'administracion/canciones/:id', loadComponent: () => import('./pages/cancion-form').then(m => m.CancionForm), canActivate: [adminGuard] },
      { path: 'administracion/estudio', loadComponent: () => import('./pages/estudio').then(m => m.Estudio), canActivate: [adminGuard] },
      { path: 'administracion/estudio/nueva', loadComponent: () => import('./pages/estudio-form').then(m => m.EstudioForm), canActivate: [adminGuard] },
      { path: 'administracion/estudio/:id/parte/:pos', loadComponent: () => import('./pages/estudio-parte').then(m => m.EstudioParte), canActivate: [adminGuard] },
      { path: 'administracion/usuarios', loadComponent: () => import('./pages/usuarios-admin').then(m => m.UsuariosAdmin), canActivate: [adminGuard] },
      { path: 'administracion/estudio/:id', loadComponent: () => import('./pages/estudio-form').then(m => m.EstudioForm), canActivate: [adminGuard] },
    ],
  },
  { path: '**', redirectTo: '' },
];
