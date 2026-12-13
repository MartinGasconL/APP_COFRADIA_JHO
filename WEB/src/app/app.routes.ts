import { Routes } from '@angular/router';
import { Login } from './pages/login';
import { Shell } from './layout/shell';
import { Repertorio } from './pages/repertorio';
import { adminGuard, authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', title: 'Jesús en el Huerto de los Olivos · San Mateo de Gállego', loadComponent: () => import('./pages/landing').then(m => m.Landing) },
  { path: 'login', component: Login },
  {
    path: '', component: Shell, canActivate: [authGuard], children: [
      { path: 'repertorio', component: Repertorio },
      { path: 'repertorio/:id', loadComponent: () => import('./pages/cancion').then(m => m.Cancion) },
      { path: 'cuenta', loadComponent: () => import('./pages/cuenta').then(m => m.Cuenta) },
      { path: 'administracion', pathMatch: 'full', redirectTo: 'administracion/canciones' },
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
