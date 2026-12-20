import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Temporada, TemporadaService, fechaLarga } from '../temporada.service';

interface Acceso {
  ruta: string;
  titulo: string;
  texto: string;
  /** Trazos del icono (viewBox 24×24). */
  icono: string[];
}

/** Pestañas de la temporada en curso, en el mismo orden que en su ficha. */
const TEMPORADA: Acceso[] = [
  {
    ruta: 'prestamos',
    titulo: 'Préstamos',
    texto: 'Material entregado, devoluciones y fianzas.',
    icono: ['M7 7h11l-3-3', 'M17 17H6l3 3'],
  },
  {
    ruta: 'socios',
    titulo: 'Socios',
    texto: 'Quién sale este año y con qué instrumento.',
    icono: [
      'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
      'M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5',
      'M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.9 2.6 2.6 3 5.2',
    ],
  },
  {
    ruta: 'ensayos',
    titulo: 'Ensayos',
    texto: 'Pasar lista y ver la asistencia.',
    icono: ['M4 5h16v15H4z', 'M4 10h16M8 3v4M16 3v4', 'M9 15l2 2 4-4'],
  },
  {
    ruta: 'canciones',
    titulo: 'Canciones ensayadas',
    texto: 'Qué se ha tocado en cada ensayo.',
    icono: [
      'M9 18V5l11-2v13M9 8l11-2',
      'M6 20a3 2 0 1 0 0-4 3 2 0 0 0 0 4z',
      'M17 18a3 2 0 1 0 0-4 3 2 0 0 0 0 4z',
    ],
  },
  {
    ruta: 'gastos',
    titulo: 'Gastos',
    texto: 'Gastos, abonos y lo pendiente de pagar.',
    icono: ['M3 6h18v12H3z', 'M3 10h18', 'M7 15h4'],
  },
  {
    ruta: 'notas',
    titulo: 'Notas',
    texto: 'Lo que hay que recordar para la próxima.',
    icono: ['M5 3h10l4 4v14H5z', 'M15 3v4h4', 'M8 12h8M8 16h6'],
  },
  {
    ruta: 'configuracion',
    titulo: 'Configuración',
    texto: 'Fechas, días de ensayo y repertorio del año.',
    icono: [
      'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
      'M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z',
    ],
  },
];

const MUSICA: Acceso[] = [
  {
    ruta: '/administracion/canciones',
    titulo: 'Canciones',
    texto: 'Partituras, audios e información de cada canción.',
    icono: ['M4 3h16v18H4z', 'M8 8h8M8 12h8M8 16h5'],
  },
  {
    ruta: '/administracion/estudio',
    titulo: 'Estudio',
    texto: 'Grabar y montar las partes de las canciones.',
    icono: ['M5 3v18M12 3v18M19 3v18', 'M2 8h6M9 16h6M16 9h6'],
  },
  {
    ruta: '/repertorio',
    titulo: 'Repertorio',
    texto: 'Lo que ven los socios para ensayar en casa.',
    icono: [
      'M9 18V5l11-2v13M9 8l11-2',
      'M6 20a3 2 0 1 0 0-4 3 2 0 0 0 0 4z',
      'M17 18a3 2 0 1 0 0-4 3 2 0 0 0 0 4z',
    ],
  },
];

/** Página de bienvenida del administrador: la temporada en curso y accesos a lo de cada día. */
@Component({
  imports: [RouterLink],
  template: `<section class="admin-workspace">
    <header class="admin-heading">
      <div>
        <p class="eyebrow">Inicio</p>
        @if (cargando()) {
          <h1>Temporada actual</h1>
          <p role="status">Cargando…</p>
        } @else if (temporada(); as t) {
          <h1>Temporada {{ t.anio }}</h1>
          <p>Del {{ fecha(t.fechaInicio) }} al {{ fecha(t.fechaFin) }}</p>
        } @else {
          <h1>Sin temporada en curso</h1>
          <p>Crea la temporada de este año para tener aquí sus accesos.</p>
        }
      </div>
      @if (!cargando() && !temporada()) {
        <a class="primary-btn" routerLink="/administracion/temporadas/nueva">Nueva temporada</a>
      }
    </header>
    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }

    @if (temporada(); as t) {
      <div class="ini-progreso">
        <div class="ini-progreso-cab">
          <span id="ini-progreso-titulo">Temporada completada</span>
          <strong>{{ porcentaje() }} %</strong>
        </div>
        <div
          class="ini-barra"
          role="progressbar"
          aria-labelledby="ini-progreso-titulo"
          aria-valuemin="0"
          aria-valuemax="100"
          [attr.aria-valuenow]="porcentaje()"
          [attr.aria-valuetext]="
            porcentaje() + ' %: ' + hechos() + ' de ' + t.dias.length + ' ensayos'
          "
        >
          <span [style.width.%]="porcentaje()"></span>
        </div>
        <small>{{ hechos() }} de {{ t.dias.length }} ensayos hechos</small>
      </div>

      <section class="glass-panel admin-panel" aria-labelledby="ini-temporada">
        <h2 id="ini-temporada">Temporada {{ t.anio }}</h2>
        <nav class="ini-grid" aria-label="Pestañas de la temporada actual">
          @for (a of accesosTemporada; track a.ruta) {
            <a class="ini-card" [routerLink]="'/administracion/temporadas/' + t.id + '/' + a.ruta">
              <span class="ini-icono" aria-hidden="true"
                ><svg viewBox="0 0 24 24">
                  @for (d of a.icono; track $index) {
                    <path [attr.d]="d" />
                  }</svg></span
              ><b>{{ a.titulo }}</b
              ><small>{{ a.texto }}</small>
            </a>
          }
        </nav>
      </section>
    }

    <section class="glass-panel admin-panel" aria-labelledby="ini-musica">
      <h2 id="ini-musica">Música</h2>
      <nav class="ini-grid" aria-label="Música">
        @for (a of accesosMusica; track a.ruta) {
          <a class="ini-card" [routerLink]="a.ruta">
            <span class="ini-icono" aria-hidden="true"
              ><svg viewBox="0 0 24 24">
                @for (d of a.icono; track $index) {
                  <path [attr.d]="d" />
                }</svg></span
            ><b>{{ a.titulo }}</b
            ><small>{{ a.texto }}</small>
          </a>
        }
      </nav>
    </section>
  </section>`,
  styles: [
    `
      .admin-panel h2 {
        margin: 0 0 16px;
      }
      .ini-progreso {
        display: grid;
        gap: 10px;
        padding: 20px;
        background: var(--surface-soft);
        border: 1px solid var(--border);
        border-radius: var(--radius-control);
      }
      .ini-progreso-cab {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
      }
      .ini-progreso-cab span {
        font-size: 12px;
        text-transform: uppercase;
        font-weight: 700;
        letter-spacing: 0.05em;
      }
      .ini-progreso-cab strong {
        font-size: 32px;
        line-height: 1;
        color: var(--color-brand);
      }
      .ini-barra {
        height: 14px;
        border-radius: 999px;
        background: var(--tint);
        border: 1px solid var(--tint-border);
        overflow: hidden;
      }
      .ini-barra span {
        display: block;
        height: 100%;
        border-radius: inherit;
        background: linear-gradient(90deg, var(--color-brand-dark), var(--color-brand-light));
        transition: width 600ms ease;
      }
      .ini-progreso small {
        color: var(--muted);
        font-size: 14px;
      }
      .ini-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr));
        gap: 14px;
      }
      .ini-card {
        display: grid;
        grid-template-columns: auto 1fr;
        grid-template-rows: auto 1fr;
        column-gap: 12px;
        row-gap: 4px;
        align-items: center;
        min-height: 100%;
        padding: 16px;
        background: var(--surface-soft);
        border: 1px solid var(--border);
        border-radius: var(--radius-control);
        color: var(--color-text);
        text-decoration: none;
        transition:
          border-color var(--motion-fast),
          transform var(--motion-fast),
          box-shadow var(--motion-fast);
      }
      .ini-card b {
        font-size: 17px;
        color: var(--color-brand);
      }
      .ini-card small {
        grid-column: 2;
        align-self: start;
        color: var(--muted);
        font-size: 14px;
        line-height: 1.4;
      }
      .ini-icono {
        grid-row: span 2;
        align-self: start;
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        border-radius: 12px;
        background: var(--tint);
        color: var(--color-brand);
      }
      .ini-icono svg {
        width: 22px;
        height: 22px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      @media (hover: hover) {
        .ini-card:hover {
          border-color: var(--tint-border);
          box-shadow: var(--shadow-soft);
          transform: translateY(-1px);
        }
      }
      .ini-card:focus-visible {
        outline: 3px solid var(--color-brand);
        outline-offset: 2px;
      }
      @media (max-width: 560px) {
        .ini-progreso {
          padding: 16px;
        }
        .ini-progreso-cab strong {
          font-size: 26px;
        }
        .ini-grid {
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        .ini-card {
          grid-template-columns: 1fr;
          grid-template-rows: auto;
          align-content: start;
          row-gap: 10px;
          padding: 14px;
        }
        .ini-icono {
          grid-row: auto;
          width: 40px;
          height: 40px;
        }
        .ini-card b {
          font-size: 15px;
        }
        .ini-card small {
          display: none;
        }
      }
    `,
  ],
})
export class Inicio {
  private api = inject(TemporadaService);
  accesosTemporada = TEMPORADA;
  accesosMusica = MUSICA;
  cargando = signal(true);
  error = signal('');
  temporada = signal<Temporada | null>(null);
  private hoy = new Date().toLocaleDateString('sv-SE');
  /** Ensayos ya celebrados (hasta hoy incluido). */
  hechos = computed(() => this.temporada()?.dias.filter((d) => d <= this.hoy).length ?? 0);
  /** Parte de la temporada hecha: ensayos ya pasados sobre el total. */
  porcentaje = computed(() => {
    const total = this.temporada()?.dias.length ?? 0;
    return total ? Math.round((this.hechos() / total) * 100) : 0;
  });
  fecha = fechaLarga;

  constructor() {
    // Sin temporada en curso la API responde 404: se muestra el aviso, no un error.
    this.api.detalle('actual').subscribe({
      next: (t) => {
        this.temporada.set(t);
        this.cargando.set(false);
      },
      error: (e) => {
        if (e.status !== 404) this.error.set('No se pudo cargar la temporada actual.');
        this.cargando.set(false);
      },
    });
  }
}
