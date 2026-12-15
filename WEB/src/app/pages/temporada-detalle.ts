import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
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

    <nav class="season-tabs" aria-label="Apartados de la temporada">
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
      .season-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        border-bottom: 1px solid var(--border);
      }
      /* El hueco de la rejilla ya separa pestañas y contenido; el outlet no ocupa fila. */
      router-outlet {
        display: none;
      }
      .season-tabs a {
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
    { ruta: 'configuracion', nombre: 'Configuración' },
  ];
  temporada = signal<Temporada | null>(null);
  error = signal('');
  fecha = fechaLarga;

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('temporada') ?? 'actual';
    inject(TemporadaService)
      .detalle(id === 'actual' ? 'actual' : Number(id))
      .subscribe({
        next: (t) => this.temporada.set(t),
        error: (e) => this.error.set(e.error?.detail || 'No se pudo cargar la temporada'),
      });
  }
}
