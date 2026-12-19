import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TemporadaResumen, TemporadaService, fechaLarga } from '../temporada.service';

/** Histórico de temporadas: año, número de socios, inicio y fin. */
@Component({
  imports: [RouterLink],
  template: `<section class="admin-workspace">
    <header class="admin-heading">
      <div>
        <p class="eyebrow">Administración / Temporadas</p>
        <h1>Histórico de temporadas</h1>
        <p>Pulsa una temporada para ver o cambiar sus días y canciones de ensayo.</p>
      </div>
      <a class="primary-btn" routerLink="/administracion/temporadas/nueva">Nueva temporada</a>
    </header>
    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }
    <section class="glass-panel admin-panel" aria-label="Temporadas">
      @if (loading()) {
        <p role="status">Cargando…</p>
      } @else {
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Año</th>
                <th>Número de socios</th>
                <th>Fecha de inicio</th>
                <th>Fecha de fin</th>
                <th><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              @for (t of temporadas(); track t.id) {
                <tr class="row-link" (click)="abrir(t)">
                  <td class="fila-titulo">
                    <a
                      [routerLink]="'/administracion/temporadas/' + t.id"
                      (click)="$event.stopPropagation()"
                      >{{ t.anio }}</a
                    >
                    @if (t.actual) {
                      <span class="status-pill" data-state="en curso">actual</span>
                    }
                    <span class="fila-sub" aria-hidden="true"
                      >{{ t.socios }} {{ t.socios === 1 ? 'socio' : 'socios' }} ·
                      {{ fecha(t.fechaInicio) }} – {{ fecha(t.fechaFin) }}</span
                    >
                  </td>
                  <td class="solo-escritorio" data-label="Socios">{{ t.socios }}</td>
                  <td class="solo-escritorio" data-label="Del">{{ fecha(t.fechaInicio) }}</td>
                  <td class="solo-escritorio" data-label="al">{{ fecha(t.fechaFin) }}</td>
                  <td (click)="$event.stopPropagation()">
                    <span class="row-actions">
                      @if (confirmar() === t.id) {
                        <button
                          type="button"
                          class="icon-action danger"
                          (click)="borrar(t)"
                          [disabled]="busy()"
                          title="Confirmar borrado"
                          [attr.aria-label]="'Confirmar borrado de la temporada ' + t.anio"
                        >
                          <svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7" /></svg>
                        </button>
                        <button
                          type="button"
                          class="icon-action"
                          (click)="confirmar.set(null)"
                          title="Cancelar"
                          aria-label="Cancelar"
                        >
                          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
                        </button>
                      } @else {
                        <a
                          class="icon-action"
                          [routerLink]="'/administracion/temporadas/' + t.id + '/configuracion'"
                          title="Editar"
                          [attr.aria-label]="'Editar la temporada ' + t.anio"
                        >
                          <svg viewBox="0 0 24 24">
                            <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
                          </svg>
                        </a>
                        <button
                          type="button"
                          class="icon-action danger"
                          (click)="confirmar.set(t.id)"
                          title="Borrar"
                          [attr.aria-label]="'Borrar la temporada ' + t.anio"
                        >
                          <svg viewBox="0 0 24 24">
                            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                          </svg>
                        </button>
                      }
                    </span>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5">Aún no hay temporadas. Crea la primera con «Nueva temporada».</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  </section>`,
  styles: [
    `
      .row-link {
        cursor: pointer;
      }
      .row-link:hover {
        background: #fffcfa;
      }
      .status-pill {
        margin-left: 8px;
      }
      @media (max-width: 600px) {
        .fila-titulo .status-pill {
          padding: 1px 8px;
          font-size: 12px;
          vertical-align: 2px;
        }
      }
    `,
  ],
})
export class TemporadasHistorico {
  private api = inject(TemporadaService);
  private router = inject(Router);
  temporadas = signal<TemporadaResumen[]>([]);
  loading = signal(true);
  error = signal('');
  busy = signal(false);
  confirmar = signal<number | null>(null);
  fecha = fechaLarga;

  constructor() {
    this.load();
  }

  load() {
    this.api.lista().subscribe({
      next: (t) => {
        this.temporadas.set(t);
        this.loading.set(false);
      },
      error: (e) => {
        this.loading.set(false);
        this.error.set(e.error?.detail || 'No se pudieron cargar las temporadas');
      },
    });
  }

  abrir(t: TemporadaResumen) {
    this.router.navigate(['/administracion/temporadas', t.id]);
  }

  borrar(t: TemporadaResumen) {
    this.busy.set(true);
    this.api.borrar(t.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirmar.set(null);
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.confirmar.set(null);
        this.error.set(e.error?.detail || `No se pudo borrar la temporada ${t.anio}`);
      },
    });
  }
}
