import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { today } from '../admin.service';
import { Matriz, TemporadaService, TipoMatriz } from '../temporada.service';

const CORTA = new Intl.DateTimeFormat('es-ES', {
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
});
const LARGA = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const MES = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const aFecha = (iso: string) => new Date(iso + 'T00:00:00');

/**
 * Ensayos de una temporada: quién asistió (asistencia) o qué se tocó (canciones).
 * - Registro diario: un día, con su lista para marcar. Es donde se apunta.
 * - Matriz: toda la temporada de un vistazo, solo para consultar; tocar un día abre su registro.
 */
@Component({
  imports: [RouterLink],
  template: `<section class="admin-workspace">
    @if (!embebido) {
      <header class="admin-heading">
        <div>
          <h1>{{ tipo === 'asistencia' ? 'Asistencia a ensayos' : 'Canciones ensayadas' }}</h1>
        </div>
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
        <div class="vistas" role="group" aria-label="Forma de ver los ensayos">
          <button type="button" [attr.aria-pressed]="!enMatriz()" (click)="enMatriz.set(false)">
            Registro diario
          </button>
          <button type="button" [attr.aria-pressed]="enMatriz()" (click)="enMatriz.set(true)">
            Matriz
          </button>
        </div>

        @if (!enMatriz()) {
          <section class="glass-panel registro" aria-label="Registro del día">
            <header class="dia-cab">
              <button
                type="button"
                class="dia-btn"
                (click)="mover(-1)"
                [disabled]="!anterior()"
                aria-label="Ensayo anterior"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
              </button>
              <div class="dia-nombre" aria-live="polite">
                <h2>{{ larga(dia()) }}</h2>
                <p>
                  @if (hayEnsayo()) {
                    <b>{{ totalDia(dia()) }}</b> de {{ m.filas.length }}
                    {{ tipo === 'asistencia' ? 'asistieron' : 'canciones' }}
                  } @else {
                    Sin ensayo
                  }
                </p>
              </div>
              <button
                type="button"
                class="dia-btn"
                (click)="mover(1)"
                [disabled]="!siguiente()"
                aria-label="Ensayo siguiente"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
              </button>
              <button
                type="button"
                class="dia-btn dia-cal"
                (click)="abrirCalendario()"
                [attr.aria-expanded]="calendario()"
                aria-label="Elegir día en el calendario"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M3 10h18M8 3v4M16 3v4" />
                </svg>
              </button>
              <button
                type="button"
                class="outline dia-hoy"
                (click)="irAHoy()"
                [attr.aria-pressed]="dia() === hoy()"
              >
                Hoy
              </button>
            </header>

            @if (calendario()) {
              <div class="cal" role="group" aria-label="Calendario de ensayos">
                <div class="cal-mes">
                  <button
                    type="button"
                    class="dia-btn"
                    (click)="cambiarMes(-1)"
                    aria-label="Mes anterior"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
                  </button>
                  <b aria-live="polite">{{ nombreMes() }}</b>
                  <button
                    type="button"
                    class="dia-btn"
                    (click)="cambiarMes(1)"
                    aria-label="Mes siguiente"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
                  </button>
                </div>
                <div class="cal-dias">
                  @for (s of ['L', 'M', 'X', 'J', 'V', 'S', 'D']; track $index) {
                    <span class="cal-sem" aria-hidden="true">{{ s }}</span>
                  }
                  @for (c of celdas(); track $index) {
                    @if (c) {
                      <button
                        type="button"
                        [class.elegido]="c.fecha === dia()"
                        [class.hoy]="c.fecha === hoy()"
                        [disabled]="!c.ensayo"
                        (click)="elegir(c.fecha)"
                        [attr.aria-label]="larga(c.fecha) + (c.ensayo ? ', ensayo' : '')"
                        [attr.aria-pressed]="c.fecha === dia()"
                      >
                        {{ c.numero }}
                      </button>
                    } @else {
                      <span></span>
                    }
                  }
                </div>
              </div>
            }

            @if (hayEnsayo()) {
              <ul class="lista">
                @for (f of m.filas; track f.id) {
                  <li>
                    <label [class.si]="marcada(f.id, dia())">
                      <input
                        type="checkbox"
                        [checked]="marcada(f.id, dia())"
                        (change)="alternar(f.id, dia(), $any($event.target).checked)"
                        [attr.aria-label]="f.nombre"
                      />
                      <span class="lista-nombre"
                        >{{ f.nombre }}
                        @if (f.detalle) {
                          <small>{{ f.detalle }}</small>
                        }
                      </span>
                      <span
                        class="lista-total"
                        [title]="totalFila(f.id) + ' de ' + m.dias.length + ' ensayos'"
                        >{{ totalFila(f.id) }}/{{ m.dias.length }}</span
                      >
                    </label>
                  </li>
                }
              </ul>
            } @else {
              <p class="sin-ensayo">
                Este día no hay ensayo en la temporada.
                <a [routerLink]="'/administracion/temporadas/' + m.temporada.id + '/configuracion'"
                  >Añadirlo a los días de ensayo</a
                >
              </p>
            }
          </section>
        } @else {
          <section
            class="glass-panel matrix-panel"
            [attr.aria-label]="tipo === 'asistencia' ? 'Asistencia' : 'Canciones ensayadas'"
          >
            <div class="matrix-wrap" tabindex="0">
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
                        <button
                          type="button"
                          (click)="elegir(d)"
                          [attr.aria-label]="'Abrir el registro del ' + larga(d)"
                        >
                          {{ corta(d) }}
                          <b class="matrix-day">{{ totalDia(d) }}</b>
                        </button>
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
                          <b class="matrix-count">{{ totalFila(f.id) }}/{{ m.dias.length }}</b>
                        </div>
                      </th>
                      @for (d of m.dias; track d) {
                        <td>
                          @if (marcada(f.id, d)) {
                            <span class="marca">✓<span class="sr-only">Sí</span></span>
                          } @else {
                            <span class="vacia" aria-hidden="true">·</span
                            ><span class="sr-only">No</span>
                          }
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
      }
    } @else if (!error()) {
      <p role="status">Cargando…</p>
    }
  </section>`,
  styles: [
    `
      /* Solo para el lector de pantalla */
      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
      /* Conmutador de vista */
      .vistas {
        display: flex;
        gap: 4px;
        justify-self: start;
        padding: 3px;
        border: 1px solid var(--border);
        border-radius: 999px;
        background: var(--surface-solid);
      }
      .vistas button {
        min-height: 38px;
        padding: 0 16px;
        border: 0;
        border-radius: 999px;
        background: none;
        color: var(--muted);
        font-size: 14px;
        font-weight: 600;
      }
      .vistas button[aria-pressed='true'] {
        background: var(--color-brand);
        color: #fff;
      }

      /* Registro diario */
      .registro {
        max-width: 760px;
        padding: 0;
      }
      .dia-cab {
        position: sticky;
        top: 78px;
        z-index: 3;
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 8px;
        border-bottom: 1px solid var(--border);
        border-radius: var(--radius-panel) var(--radius-panel) 0 0;
        background: var(--surface-solid);
      }
      .dia-nombre {
        flex: 1;
        min-width: 0;
        text-align: center;
      }
      .dia-nombre h2 {
        margin: 0;
        color: var(--color-brand-dark);
        font-size: 18px;
        line-height: 1.25;
        text-wrap: balance;
      }
      .dia-nombre p {
        margin: 0;
        color: var(--muted);
        font-size: 13px;
      }
      .dia-nombre b {
        color: var(--color-brand);
      }
      .dia-btn {
        display: grid;
        flex: none;
        place-items: center;
        width: 42px;
        height: 42px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: none;
        color: var(--color-brand);
      }
      .dia-btn:hover:not(:disabled) {
        background: var(--surface-tint);
      }
      .dia-btn:disabled {
        opacity: 0.25;
      }
      .dia-btn svg {
        width: 22px;
        height: 22px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .dia-cal {
        border: 1px solid var(--border);
      }
      .dia-cal[aria-expanded='true'] {
        background: var(--surface-tint);
      }
      .dia-hoy {
        min-height: 42px;
        padding: 0 14px;
      }
      .dia-hoy[aria-pressed='true'] {
        border-color: var(--color-brand);
        background: var(--color-brand);
        color: #fff;
      }

      /* Calendario: solo se pueden elegir los días con ensayo */
      .cal {
        padding: 8px 12px 14px;
        border-bottom: 1px solid var(--border);
      }
      .cal-mes {
        display: flex;
        align-items: center;
        justify-content: space-between;
        max-width: 340px;
        margin: 0 auto;
      }
      .cal-dias {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 4px;
        max-width: 340px;
        margin: 0 auto;
        text-align: center;
      }
      .cal-sem {
        color: var(--muted);
        font-size: 12px;
      }
      .cal-dias button {
        display: grid;
        place-items: center;
        min-height: 40px;
        padding: 0;
        border: 1px solid transparent;
        border-radius: 12px;
        background: var(--surface-tint);
        color: var(--color-brand);
        font-size: 14px;
        font-weight: 700;
      }
      .cal-dias button:disabled {
        background: none;
        color: var(--muted);
        font-weight: 400;
        opacity: 0.6;
      }
      .cal-dias button.hoy {
        border-color: var(--color-brand);
      }
      .cal-dias button.elegido {
        background: var(--color-brand);
        color: #fff;
        opacity: 1;
      }

      .lista {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .lista li + li {
        border-top: 1px solid var(--border);
      }
      .admin-workspace .lista label {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 54px;
        padding: 6px 14px;
        color: var(--ink);
        font-size: 15px;
        font-weight: 500;
        cursor: pointer;
      }
      .lista label.si {
        background: #f8efe9;
      }
      .lista li:last-child label {
        border-radius: 0 0 var(--radius-panel) var(--radius-panel);
      }
      .lista input {
        width: 26px;
        height: 26px;
        accent-color: var(--color-brand);
      }
      .lista-nombre {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .lista label.si .lista-nombre {
        font-weight: 700;
      }
      .lista-nombre small {
        display: block;
        color: var(--muted);
        font-size: 12px;
        font-weight: 400;
      }
      .lista-total {
        color: var(--muted);
        font-size: 13px;
        font-variant-numeric: tabular-nums;
      }
      .sin-ensayo {
        margin: 0;
        padding: 20px 14px;
      }

      /* Matriz de consulta */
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
        padding: 6px 8px;
        border-bottom: 1px solid var(--border);
        text-align: center;
        white-space: nowrap;
      }
      .matrix tbody tr:last-child > * {
        border-bottom: 0;
      }
      .matrix thead th {
        position: sticky;
        top: 0;
        z-index: 2;
        padding: 0;
        background: var(--surface-tint);
        color: var(--muted);
        font-size: 12px;
        font-weight: 600;
      }
      .matrix thead button {
        width: 100%;
        min-width: 44px;
        padding: 8px 6px;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        white-space: normal;
      }
      .matrix thead button:hover {
        color: var(--color-brand);
        text-decoration: underline;
      }
      .matrix-day {
        display: block;
        color: var(--color-brand);
        font-size: 13px;
        font-variant-numeric: tabular-nums;
      }
      .matrix .matrix-name {
        position: sticky;
        left: 0;
        z-index: 1;
        min-width: 230px;
        max-width: 290px;
        padding: 6px 12px;
        background: var(--surface-solid);
        text-align: left;
        white-space: normal;
        font-weight: 600;
      }
      .matrix thead .matrix-name {
        z-index: 3;
        padding: 6px 12px;
        background: var(--surface-tint);
      }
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
      .matrix-name small {
        color: var(--muted);
        font-size: 12px;
        font-weight: 400;
      }
      .matrix td {
        position: relative;
      }
      .marca {
        display: inline-grid;
        place-items: center;
        width: 24px;
        height: 24px;
        border-radius: 7px;
        background: var(--color-brand);
        color: #fff;
        font-weight: 700;
      }
      .vacia {
        color: #c3afa3;
      }
      .matrix tbody tr:hover > * {
        background: var(--surface-tint);
      }
      @media (max-width: 600px) {
        .vistas {
          justify-self: stretch;
        }
        .vistas button {
          flex: 1;
        }
        .matrix .matrix-name {
          min-width: 134px;
          max-width: 134px;
          overflow-wrap: anywhere;
        }
        .matrix tbody .matrix-row {
          display: flex;
          flex-wrap: wrap;
          column-gap: 8px;
        }
        .matrix tbody .matrix-row > span {
          flex: 1 0 100%;
        }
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

  enMatriz = signal(false);
  hoy = signal(today());
  dia = signal(today());
  calendario = signal(false);
  /** Primer día del mes que enseña el calendario. */
  private mes = signal(today().slice(0, 8) + '01');

  hayEnsayo = computed(() => !!this.matriz()?.dias.includes(this.dia()));
  anterior = computed(() =>
    this.matriz()
      ?.dias.filter((d) => d < this.dia())
      .at(-1),
  );
  siguiente = computed(() => this.matriz()?.dias.find((d) => d > this.dia()));

  nombreMes = computed(() => mayuscula(MES.format(aFecha(this.mes()))));
  celdas = computed(() => {
    const inicio = aFecha(this.mes());
    const dias = new Set(this.matriz()?.dias);
    const total = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 0).getDate();
    const huecos = Array.from({ length: (inicio.getDay() + 6) % 7 }, () => null);
    return [
      ...huecos,
      ...Array.from({ length: total }, (_, i) => {
        const fecha = this.mes().slice(0, 8) + String(i + 1).padStart(2, '0');
        return { fecha, numero: i + 1, ensayo: dias.has(fecha) };
      }),
    ];
  });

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
        // Se abre en el ensayo de hoy; si no hay, en el último que hubo, y si no ha empezado, en el primero.
        this.dia.set(m.dias.filter((d) => d <= this.hoy()).at(-1) ?? m.dias[0] ?? this.hoy());
      },
      error: (e) =>
        this.error.set(
          e.status === 404
            ? 'Aún no hay ninguna temporada. Créala en Temporadas.'
            : e.error?.detail || 'No se pudo cargar',
        ),
    });
  }

  elegir(fecha: string) {
    this.dia.set(fecha);
    this.calendario.set(false);
    this.enMatriz.set(false);
  }
  mover(paso: 1 | -1) {
    const d = paso === 1 ? this.siguiente() : this.anterior();
    if (d) this.elegir(d);
  }
  irAHoy() {
    this.hoy.set(today()); // por si la página lleva abierta desde ayer
    this.elegir(this.hoy());
  }
  abrirCalendario() {
    this.mes.set(this.dia().slice(0, 8) + '01');
    this.calendario.update((v) => !v);
  }
  cambiarMes(paso: 1 | -1) {
    const [a, m] = this.mes().split('-').map(Number);
    const d = new Date(a, m - 1 + paso, 1);
    this.mes.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
  }

  marcada = (id: number, fecha: string) => this.marcas().has(`${id}|${fecha}`);
  totalFila = (id: number) => this.totales().filas.get(id) ?? 0;
  totalDia = (fecha: string) => this.totales().dias.get(fecha) ?? 0;
  corta = (fecha: string) => CORTA.format(aFecha(fecha));
  larga = (fecha: string) => mayuscula(LARGA.format(aFecha(fecha)));

  /** Se guarda al momento; si falla, la casilla vuelve a como estaba. */
  alternar(id: number, fecha: string, marcada: boolean) {
    const m = this.matriz();
    if (!m) return;
    this.error.set('');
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
