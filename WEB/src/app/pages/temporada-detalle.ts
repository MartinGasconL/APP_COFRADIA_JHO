import {
  Component,
  DestroyRef,
  effect,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { Temporada, TemporadaService, fechaLarga } from '../temporada.service';

/** Ficha de una temporada: cabecera común y una pestaña por apartado (rutas hijas). */
@Component({
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `<section class="admin-workspace">
    <header class="admin-heading">
      <div>
        <p class="eyebrow">Temporadas</p>
        <h1>
          Temporada {{ temporada()?.anio ?? '' }}
          @if (temporada()?.actual) {
            <span class="season-pill">actual</span>
          }
        </h1>
        @if (temporada(); as t) {
          <p>Del {{ fecha(t.fechaInicio) }} al {{ fecha(t.fechaFin) }}</p>
        }
      </div>
      <a routerLink="/administracion/temporadas">← Temporadas</a>
    </header>

    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }

    <nav
      #pestanasNav
      class="season-tabs"
      [class.hay-mas]="hayMas()"
      (scroll)="medir()"
      aria-label="Apartados de la temporada"
    >
      @for (t of pestanas; track t.ruta) {
        <a [routerLink]="t.ruta" routerLinkActive="active" ariaCurrentWhenActive="page">{{
          t.nombre
        }}</a>
      }
    </nav>

    <router-outlet />
  </section>`,
  styles: [
    `
      h1 {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .season-pill {
        padding: 3px 10px;
        border-radius: 999px;
        background: var(--color-brand);
        color: #fff;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.02em;
      }
      /* Una sola fila: si no caben (móvil), se deslizan de lado */
      .season-tabs {
        display: flex;
        gap: 4px;
        overflow-x: auto;
        overscroll-behavior-x: contain;
        scrollbar-width: none;
        border-bottom: 1px solid var(--border);
      }
      .season-tabs::-webkit-scrollbar {
        display: none;
      }
      /* El hueco de la rejilla ya separa pestañas y contenido; el outlet no ocupa fila. */
      router-outlet {
        display: none;
      }
      .season-tabs a {
        flex: none;
        white-space: nowrap;
        margin-bottom: -1px;
        padding: 10px 16px;
        border-bottom: 3px solid transparent;
        color: var(--muted);
        font-weight: 600;
        text-decoration: none;
      }
      .season-tabs a:hover {
        color: var(--ink);
      }
      .season-tabs a.active {
        border-bottom-color: var(--color-brand);
        color: var(--color-brand);
      }
      @media (max-width: 600px) {
        .season-tabs a {
          padding: 10px 12px;
        }
        /* Se difumina el borde derecho: indica que hay más pestañas deslizando */
        .season-tabs.hay-mas {
          mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent);
        }
      }
    `,
  ],
})
export class TemporadaDetalle {
  readonly pestanas = [
    { ruta: 'prestamos', nombre: 'Préstamos' },
    { ruta: 'socios', nombre: 'Socios' },
    { ruta: 'ensayos', nombre: 'Ensayos' },
    { ruta: 'canciones', nombre: 'Canciones' },
    { ruta: 'gastos', nombre: 'Gastos' },
    { ruta: 'notas', nombre: 'Notas' },
    { ruta: 'configuracion', nombre: 'Configuración' },
  ];
  temporada = signal<Temporada | null>(null);
  error = signal('');
  fecha = fechaLarga;

  private nav = viewChild<ElementRef<HTMLElement>>('pestanasNav');

  /** Quedan pestañas ocultas a la derecha. */
  hayMas = signal(false);
  medir() {
    const nav = this.nav()?.nativeElement;
    this.hayMas.set(!!nav && nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4);
  }

  /** La pestaña abierta siempre a la vista, aunque esté al final de la fila. */
  private centrarActiva() {
    const nav = this.nav()?.nativeElement;
    const activa = nav?.querySelector<HTMLElement>('a.active');
    if (nav && activa && nav.scrollWidth > nav.clientWidth)
      nav.scrollTo({ left: activa.offsetLeft - (nav.clientWidth - activa.offsetWidth) / 2 });
    this.medir();
  }

  constructor() {
    afterNextRender(() => this.centrarActiva());
    // Al entrar directamente en una pestaña, las pestañas aparecen cuando llega la temporada.
    effect(() => {
      if (this.temporada()) setTimeout(() => this.centrarActiva());
    });
    const navegacion = inject(Router).events.subscribe((e) => {
      if (e instanceof NavigationEnd) setTimeout(() => this.centrarActiva());
    });
    inject(DestroyRef).onDestroy(() => navegacion.unsubscribe());
    const id = inject(ActivatedRoute).snapshot.paramMap.get('temporada') ?? 'actual';
    inject(TemporadaService)
      .detalle(id === 'actual' ? 'actual' : Number(id))
      .subscribe({
        next: (t) => this.temporada.set(t),
        error: (e) => this.error.set(e.error?.detail || 'No se pudo cargar la temporada'),
      });
  }
}
