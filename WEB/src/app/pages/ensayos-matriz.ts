import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Matriz, TemporadaService, TipoMatriz } from '../temporada.service';

const CABECERA = new Intl.DateTimeFormat('es-ES', {
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
});

/**
 * Matriz de ensayos de una temporada.
 * - asistencia: filas = socios asignados a la temporada; casilla = asistió ese día.
 * - canciones: filas = canciones de la temporada; casilla = se ensayó ese día.
 */
@Component({
  imports: [RouterLink],
  template: `<section class="admin-workspace">
    @if (!embebido) {
      <header class="admin-heading">
        <div>
          <p class="eyebrow">Temporada {{ matriz()?.temporada?.anio ?? '' }} / Ensayos</p>
          <h1>{{ tipo === 'asistencia' ? 'Asistencia a ensayos' : 'Canciones ensayadas' }}</h1>
          <p>
            {{
              tipo === 'asistencia'
                ? 'Marca quién asistió a cada ensayo.'
                : 'Marca qué canciones se ensayaron cada día.'
            }}
          </p>
        </div>
        @if (matriz(); as m) {
          <a [routerLink]="'/administracion/temporadas/' + m.temporada.id + '/configuracion'"
            >Días y canciones de la temporada</a
          >
        }
      </header>
    }

    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }

    @if (matriz(); as m) {
      @if (!m.dias.length || !m.filas.length) {
        <p class="glass-panel admin-panel">
          @if (!m.dias.length) {
            Esta temporada aún no tiene días de ensayo.
          }
          @if (!m.filas.length) {
            {{
              tipo === 'asistencia'
                ? 'Ningún socio tiene asignación en esta temporada.'
                : 'Esta temporada aún no tiene canciones a ensayar.'
            }}
          }
          <a [routerLink]="'/administracion/temporadas/' + m.temporada.id + '/configuracion'"
            >Configurar la temporada</a
          >
        </p>
      } @else {
        <section
          class="glass-panel admin-panel matrix-panel"
          [attr.aria-label]="tipo === 'asistencia' ? 'Asistencia' : 'Canciones ensayadas'"
        >
          <div class="matrix-wrap">
            <table class="matrix">
              <thead>
                <tr>
                  <th scope="col" class="matrix-name">
                    <div class="matrix-row">
                      <span>{{ tipo === 'asistencia' ? 'Socio' : 'Canción' }}</span>
                      <span class="matrix-count">Total</span>
                    </div>
                  </th>
                  @for (d of m.dias; track d) {
                    <th scope="col">
                      {{ cabecera(d) }}
                      <b
                        class="matrix-day"
                        [title]="
                          totalDia(d) +
                          ' de ' +
                          m.filas.length +
                          (tipo === 'asistencia' ? ' socios' : ' canciones')
                        "
                        >{{ totalDia(d) }}</b
                      >
                    </th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (f of m.filas; track f.id) {
                  <tr>
                    <th scope="row" class="matrix-name">
                      <div class="matrix-row">
                        <span>{{ f.nombre }}</span>
                        @if (f.detalle) {
                          <small>{{ f.detalle }}</small>
                        }
                        <b
                          class="matrix-count"
                          [title]="totalFila(f.id) + ' de ' + m.dias.length + ' ensayos'"
                          >{{ totalFila(f.id) }}/{{ m.dias.length }}</b
                        >
                      </div>
                    </th>
                    @for (d of m.dias; track d) {
                      <td>
                        <input
                          type="checkbox"
                          [checked]="marcada(f.id, d)"
                          (change)="alternar(f.id, d, $any($event.target).checked)"
                          [attr.aria-label]="f.nombre + ', ' + cabecera(d)"
                        />
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
    } @else if (!error()) {
      <p role="status">Cargando…</p>
    }
  </section>`,
  styles: [
    `
      .matrix-panel {
        padding: 0;
        overflow: hidden;
      }
      .matrix-wrap {
        overflow: auto;
        max-height: calc(100dvh - 260px);
      }
      .matrix {
        border-collapse: separate;
        border-spacing: 0;
        font-size: 13px;
      }
      .matrix th,
      .matrix td {
        padding: 8px 10px;
        border-bottom: 1px solid var(--border);
        text-align: center;
        white-space: nowrap;
      }
      .matrix thead th {
        position: sticky;
        top: 0;
        z-index: 2;
        background: #fcfaf8;
        color: var(--muted);
        font-size: 11px;
        font-weight: 700;
        text-transform: capitalize;
      }
      .matrix .matrix-name {
        position: sticky;
        left: 0;
        z-index: 1;
        min-width: 230px;
        max-width: 290px;
        background: #fffdf8;
        text-align: left;
        white-space: normal;
        font-weight: 600;
      }
      .matrix thead .matrix-name {
        z-index: 3;
      }
      /* Nombre a la izquierda y su recuento a la derecha, dentro de la columna fija */
      .matrix-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        column-gap: 12px;
      }
      .matrix-count {
        grid-row: 1 / span 2;
        grid-column: 2;
        color: var(--color-brand);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .matrix thead .matrix-count {
        color: inherit;
      }
      .matrix .matrix-name small {
        color: var(--muted);
        font-weight: 400;
        font-size: 12px;
      }
      .matrix input[type='checkbox'] {
        width: 22px;
        height: 22px;
        accent-color: var(--color-brand);
        cursor: pointer;
      }
      /* Total del día, bajo la fecha y siempre a la vista */
      .matrix-day {
        display: block;
        margin-top: 2px;
        color: var(--color-brand);
        font-size: 13px;
        font-variant-numeric: tabular-nums;
      }
      /* En el móvil, nombre estrecho y día en dos líneas: caben el doble de ensayos */
      @media (max-width: 600px) {
        .matrix th,
        .matrix td {
          padding: 8px 6px;
        }
        .matrix .matrix-name {
          min-width: 134px;
          max-width: 134px;
          padding-left: 12px;
          overflow-wrap: anywhere;
        }
        /* El recuento baja a la línea del instrumento para no ensanchar la columna */
        .matrix tbody .matrix-row {
          display: flex;
          flex-wrap: wrap;
          column-gap: 8px;
        }
        .matrix tbody .matrix-row > span {
          flex: 1 0 100%;
        }
        .matrix thead th:not(.matrix-name) {
          min-width: 42px;
          white-space: normal;
        }
      }
      .matrix tbody tr:hover td,
      .matrix tbody tr:hover th {
        background: #fff8f2;
      }
    `,
  ],
})
export class EnsayosMatriz {
  private api = inject(TemporadaService);
  private route = inject(ActivatedRoute);

  readonly tipo = this.route.snapshot.data['tipo'] as TipoMatriz;
  /** Dentro de la ficha de la temporada la cabecera la pone la ficha. */
  readonly embebido = !!this.route.snapshot.data['embebido'];
  private temporada = this.route.snapshot.paramMap.get('temporada') ?? 'actual';

  matriz = signal<Matriz | null>(null);
  marcas = signal(new Set<string>());
  error = signal('');

  private totales = computed(() => {
    const filas = new Map<number, number>();
    const dias = new Map<string, number>();
    for (const k of this.marcas()) {
      const [id, fecha] = k.split('|');
      filas.set(+id, (filas.get(+id) ?? 0) + 1);
      dias.set(fecha, (dias.get(fecha) ?? 0) + 1);
    }
    return { filas, dias };
  });

  constructor() {
    const id = this.temporada === 'actual' ? 'actual' : Number(this.temporada);
    this.api.matriz(id, this.tipo).subscribe({
      next: (m) => {
        this.matriz.set(m);
        this.marcas.set(new Set(m.marcas.map((x) => `${x.id}|${x.fecha}`)));
      },
      error: (e) =>
        this.error.set(
          e.status === 404
            ? 'Aún no hay ninguna temporada. Créala en Temporadas › Histórico.'
            : e.error?.detail || 'No se pudo cargar',
        ),
    });
  }

  marcada = (id: number, fecha: string) => this.marcas().has(`${id}|${fecha}`);
  totalFila = (id: number) => this.totales().filas.get(id) ?? 0;
  totalDia = (fecha: string) => this.totales().dias.get(fecha) ?? 0;
  cabecera = (fecha: string) => CABECERA.format(new Date(fecha + 'T00:00:00'));

  /** Se guarda al momento; si falla, la casilla vuelve a como estaba. */
  alternar(id: number, fecha: string, marcada: boolean) {
    const m = this.matriz();
    if (!m) return;
    this.poner(id, fecha, marcada);
    this.api.marcar(m.temporada.id, this.tipo, id, fecha, marcada).subscribe({
      error: (e) => {
        this.poner(id, fecha, !marcada);
        this.error.set(e.error?.detail || 'No se pudo guardar la marca');
      },
    });
  }

  private poner(id: number, fecha: string, marcada: boolean) {
    const s = new Set(this.marcas());
    marcada ? s.add(`${id}|${fecha}`) : s.delete(`${id}|${fecha}`);
    this.marcas.set(s);
  }
}
