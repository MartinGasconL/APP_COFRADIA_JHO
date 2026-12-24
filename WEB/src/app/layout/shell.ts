import {
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { A11yModule } from '@angular/cdk/a11y';
import { Router, NavigationEnd, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { DataService } from '../data.service';
import { TemporadaService } from '../temporada.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, A11yModule],
  template: `
    <div class="layout" [class.nav-open]="navOpen()">
      <a class="skip-link" href="#contenido">Saltar al contenido</a>
      <aside id="navigation" [cdkTrapFocus]="navOpen()">
        <header>
          <img class="brand-logo" src="logo.png" alt="Tambores y bombos" />
          <button type="button" class="nav-close" (click)="closeNav()" aria-label="Cerrar menú">
            ×
          </button>
        </header>
        <nav aria-label="Navegación principal">
          @if (auth.isAdmin()) {
            <a
              routerLink="/inicio"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              (click)="navOpen.set(false)"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 11l9-7 9 7" />
                <path d="M5 10v10h14V10M10 20v-6h4v6" /></svg
              >Inicio</a
            >
          }
          <p class="nav-label">Tu música</p>
          <a
            routerLink="/repertorio"
            routerLinkActive="active"
            ariaCurrentWhenActive="page"
            (click)="navOpen.set(false)"
            ><svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 18V5l11-2v13M9 8l11-2" />
              <ellipse cx="6" cy="18" rx="3" ry="2" />
              <ellipse cx="17" cy="16" rx="3" ry="2" /></svg
            >Repertorio</a
          >
          @if (auth.isAdmin()) {
            <p class="nav-label">Administración</p>
            <a
              routerLink="/administracion/canciones"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              (click)="navOpen.set(false)"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="4" y="3" width="16" height="18" rx="2" />
                <path d="M8 8h8M8 12h8M8 16h5" /></svg
              >Canciones</a
            >
            <a
              routerLink="/administracion/estudio"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              (click)="navOpen.set(false)"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 3v18M12 3v18M19 3v18M2 8h6M9 16h6M16 9h6" /></svg
              >Estudio</a
            >
            <a
              routerLink="/administracion/material/inventario"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              (click)="navOpen.set(false)"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 7l9-4 9 4-9 4-9-4z" />
                <path d="M3 7v10l9 4 9-4V7M12 11v10" /></svg
              >Inventario</a
            >
            <a
              routerLink="/administracion/temporadas/actual/prestamos"
              [class.active]="enPrestamos()"
              [attr.aria-current]="enPrestamos() ? 'page' : null"
              (click)="navOpen.set(false)"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 7h11l-3-3M17 17H6l3 3" /></svg
              >Préstamos</a
            >
            <a
              routerLink="/administracion/temporadas"
              [class.active]="enTemporadas()"
              [attr.aria-current]="enTemporadas() ? 'page' : null"
              (click)="navOpen.set(false)"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M3 10h18M8 3v4M16 3v4" /></svg
              >Temporadas</a
            >
            <p class="nav-label">Configuración</p>
            <a
              routerLink="/administracion/configuracion/catalogo"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              (click)="navOpen.set(false)"
              >Catálogo</a
            >
            <a
              routerLink="/administracion/usuarios"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              (click)="navOpen.set(false)"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="9" cy="8" r="3.5" />
                <path
                  d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.9 2.6 2.6 3 5.2"
                /></svg
              >Usuarios</a
            >
          }
        </nav>
        <div class="sidebar-footer">
          @if (apiVersion()) {
            <small>API v{{ apiVersion() }}</small>
          }
        </div>
      </aside>

      <div class="scrim" (click)="closeNav()" aria-hidden="true"></div>

      <main>
        <div class="topbar">
          <button
            type="button"
            class="icon-btn menu"
            (click)="navOpen.set(!navOpen())"
            aria-label="Abrir menú"
            [attr.aria-expanded]="navOpen()"
            aria-controls="navigation"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                d="M4 7h16M4 12h16M4 17h16"
              />
            </svg>
          </button>
          <span class="topbar-title"><b>Tambores y bombos</b><span> / </span>Espacio de socios</span
          ><span class="topbar-caption">Jesús en el Huerto de los Olivos</span>
          <a
            class="account-link"
            routerLink="/cuenta"
            title="Mi cuenta"
            [attr.aria-label]="'Mi cuenta: ' + (auth.user()?.username ?? '')"
            ><span aria-hidden="true">{{ initial() }}</span
            ><b>{{ auth.user()?.username }}</b></a
          >
          <button
            type="button"
            class="icon-btn user"
            (click)="logout()"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M9 4H4v16h5M10 12h10m-4-4 4 4-4 4"
              />
            </svg>
          </button>
        </div>
        <article class="page-content" id="contenido" tabindex="-1"><router-outlet /></article>
      </main>
      @if (!enCancion()) {
        <div
          class="mobile-dock"
          role="group"
          aria-label="Accesos principales"
          [class.dock-hidden]="navOpen()"
        >
          @if (auth.isAdmin()) {
            <a
              routerLink="/administracion/temporadas/actual"
              [class.active]="enTemporadaActual()"
              [attr.aria-current]="enTemporadaActual() ? 'page' : null"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M3 10h18M8 3v4M16 3v4" /></svg
              ><span>Temporada actual</span></a
            >
            <a
              routerLink="/administracion/material/inventario"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 7l9-4 9 4-9 4-9-4z" />
                <path d="M3 7v10l9 4 9-4V7M12 11v10" /></svg
              ><span>Inventario</span></a
            >
            <a
              routerLink="/administracion/temporadas/actual/prestamos"
              [class.active]="enPrestamos()"
              [attr.aria-current]="enPrestamos() ? 'page' : null"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 7h11l-3-3M17 17H6l3 3" /></svg
              ><span>Préstamos</span></a
            >
          } @else {
            <!-- Un socio no entra en administración: conserva su acceso al repertorio -->
            <a routerLink="/repertorio" routerLinkActive="active" ariaCurrentWhenActive="page"
              ><svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 18V5l11-2v13M9 8l11-2" />
                <ellipse cx="6" cy="18" rx="3" ry="2" />
                <ellipse cx="17" cy="16" rx="3" ry="2" /></svg
              ><span>Repertorio</span></a
            >
          }
        </div>
      }
    </div>
  `,
  styleUrl: './shell.scss',
})
export class Shell implements OnInit {
  auth = inject(AuthService);
  private router = inject(Router);
  private data = inject(DataService);
  private destroyRef = inject(DestroyRef);
  private http = inject(HttpClient);

  private temporadas = inject(TemporadaService);

  navOpen = signal(false);
  private url = signal(this.router.url);
  /** En la barra inferior se marca solo la temporada en curso, no las antiguas. */
  /** Préstamos: la pestaña de una temporada o la ficha de un préstamo. */
  enPrestamos = computed(() => {
    const u = this.url().split(/[?#]/)[0];
    return (
      /^\/administracion\/temporadas\/[^/]+\/prestamos$/.test(u) ||
      u.startsWith('/administracion/material/prestamos')
    );
  });
  enCancion = computed(() => /^\/repertorio\/\d+/.test(this.url()));
  enTemporadas = computed(
    () => this.url().startsWith('/administracion/temporadas') && !this.enPrestamos(),
  );
  enTemporadaActual = computed(() => {
    const id = this.temporadas.actualId();
    return (
      id !== null &&
      this.url().split('/')[3] === String(id) &&
      this.url().startsWith('/administracion/temporadas/')
    );
  });
  /** Versión desplegada de la API, en el pie del menú. */
  apiVersion = signal('');

  ngOnInit() {
    this.data.load().subscribe();
    this.http.get<{ version: string }>(`${environment.apiBaseUrl}/api/v1/version`).subscribe({
      next: (v) => this.apiVersion.set(v.version),
      error: () => this.apiVersion.set(''),
    });
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.url.set(this.router.url);
        this.navOpen.set(false);
      });
  }

  @HostListener('document:keydown.escape')
  closeNav() {
    this.navOpen.set(false);
  }

  @HostListener('window:resize')
  onResize() {
    if (window.innerWidth > 900) this.navOpen.set(false);
  }

  initial() {
    return (this.auth.user()?.username ?? '?').charAt(0).toUpperCase();
  }

  logout() {
    this.navOpen.set(false);
    this.auth.logout().subscribe(() => this.router.navigate(['/login']));
  }
}
