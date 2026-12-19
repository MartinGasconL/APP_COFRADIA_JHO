import { Component, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  AdminService,
  ArticuloResumen,
  ESTADOS_ARTICULO,
  GRUPOS,
  Material,
} from '../admin.service';
import { ArticuloPanel } from './articulo-panel';
import { UnidadPanel } from './unidad-panel';

/** Fila de la tabla: una unidad con código (TA1…) o un artículo que se lleva por cantidad (Escudo…). */
interface Fila {
  tipo: 'unidad' | 'articulo';
  id: number;
  codigo: string | null;
  articuloId: number;
  nombre: string;
  grupo: string | null;
  ubicacion: string | null;
  estado: string;
  existencias: number;
}

/** Qué hay abierto en la ventana. */
type Ventana =
  | { vista: 'elegir' }
  | { vista: 'articulo'; id: number | null; editar: boolean }
  | { vista: 'unidad'; id: number | null; editar: boolean };

@Component({
  imports: [FormsModule, ArticuloPanel, UnidadPanel],
  template: `<section class="admin-workspace">
    <header class="admin-heading">
      <div>
        <p class="eyebrow">Administración / Material</p>
        <h1>Inventario</h1>
        <p>Unidades con código y artículos por cantidad, con su histórico.</p>
      </div>
      <button type="button" class="primary-btn" (click)="abrir({ vista: 'elegir' })">Nuevo</button>
    </header>

    @if (error()) {
      <p role="alert" class="admin-error">
        {{ error() }} <button class="outline" (click)="load()">Reintentar</button>
      </p>
    }

    <div class="admin-stats">
      <div class="stat-card">
        <span>Unidades con código</span><strong>{{ totalUnidades() }}</strong>
      </div>
      <div class="stat-card">
        <span>Prestadas ahora</span><strong>{{ prestadas() }}</strong>
      </div>
      <div class="stat-card">
        <span>Resultados de búsqueda</span><strong>{{ filtradas().length }}</strong>
      </div>
    </div>

    <section class="glass-panel admin-panel" aria-label="Filtros e inventario">
      <div class="admin-filters">
        <label class="admin-search"
          >Buscar
          <input
            type="search"
            [ngModel]="query()"
            (ngModelChange)="query.set($event)"
            placeholder="Buscar por código o nombre"
          />
        </label>
        <label
          >Artículo
          <select [ngModel]="articulo()" (ngModelChange)="articulo.set($event)">
            <option [ngValue]="null">Todos</option>
            @for (a of articulos(); track a.id) {
              <option [ngValue]="a.id">{{ a.nombre }}</option>
            }
          </select>
        </label>
        <label
          >Grupo
          <select [ngModel]="grupo()" (ngModelChange)="grupo.set($event)">
            <option value="">Todos</option>
            @for (g of grupos; track g) {
              <option>{{ g }}</option>
            }
          </select>
        </label>
        <label
          >Estado
          <select [ngModel]="estado()" (ngModelChange)="estado.set($event)">
            <option value="">Todos</option>
            @for (s of estados; track s) {
              <option>{{ s }}</option>
            }
          </select>
        </label>
        <label class="admin-check inv-filter">
          <input
            type="checkbox"
            [ngModel]="soloConExistencias()"
            (ngModelChange)="soloConExistencias.set($event)"
          />
          Ocultar artículos sin existencias
        </label>
      </div>

      @if (loading()) {
        <p role="status">Cargando…</p>
      } @else {
        <div class="admin-table-wrap">
          <table class="admin-table inv-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Artículo</th>
                <th>Grupo</th>
                <th>Ubicación</th>
                <th>Existencias</th>
                <th>Estado</th>
                <th><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              @for (f of filtradas(); track f.tipo + f.id) {
                <tr (click)="ver(f)">
                  <td [class.inv-sin-codigo]="!f.codigo">
                    @if (f.codigo) {
                      <button
                        type="button"
                        class="inv-open"
                        (click)="ver(f); $event.stopPropagation()"
                      >
                        {{ f.codigo }}
                      </button>
                    } @else {
                      <span class="inv-nocode">—</span>
                    }
                  </td>
                  <td class="inv-nombre">
                    @if (f.codigo) {
                      {{ f.nombre }}
                    } @else {
                      <button
                        type="button"
                        class="inv-open"
                        (click)="ver(f); $event.stopPropagation()"
                      >
                        {{ f.nombre }}
                      </button>
                    }
                    <!-- En el móvil: el estado junto al nombre y el resto de columnas en una línea secundaria -->
                    <span
                      class="status-pill inv-movil"
                      [attr.data-state]="f.estado"
                      aria-hidden="true"
                      >{{ f.estado }}</span
                    >
                    <span class="inv-sub" aria-hidden="true">{{ resumen(f) }}</span>
                  </td>
                  <td class="inv-col" data-label="Grupo" [class.inv-vacio]="!f.grupo">
                    {{ f.grupo || '—' }}
                  </td>
                  <td class="inv-col" data-label="Ubicación" [class.inv-vacio]="!f.ubicacion">
                    {{ f.ubicacion || '—' }}
                  </td>
                  <td class="inv-col" data-label="Existencias">
                    <strong>{{ f.existencias }}</strong>
                  </td>
                  <td class="inv-col">
                    <span class="status-pill" [attr.data-state]="f.estado">{{ f.estado }}</span>
                  </td>
                  <td (click)="$event.stopPropagation()">
                    <span class="row-actions">
                      @if (confirmar() === f.tipo + f.id) {
                        <button
                          type="button"
                          class="icon-action danger"
                          (click)="borrar(f)"
                          [disabled]="busy()"
                          title="Confirmar borrado"
                          [attr.aria-label]="'Confirmar borrado de ' + etiqueta(f)"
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
                        <button
                          type="button"
                          class="icon-action"
                          (click)="ver(f, true)"
                          title="Editar"
                          [attr.aria-label]="'Editar ' + etiqueta(f)"
                        >
                          <svg viewBox="0 0 24 24">
                            <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          class="icon-action danger"
                          (click)="confirmar.set(f.tipo + f.id)"
                          title="Borrar"
                          [attr.aria-label]="'Borrar ' + etiqueta(f)"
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
                  <td colspan="7">
                    @if (soloConExistencias() && filas().length) {
                      No hay resultados con existencias. Desmarca «Ocultar artículos sin
                      existencias» para ver el resto.
                    } @else {
                      No hay resultados. Puedes cambiar los filtros o pulsar «Nuevo».
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>

    <dialog
      #dialogo
      class="admin-dialog inv-dialog"
      aria-labelledby="articulo-dialog-title"
      (close)="ventana.set(null)"
    >
      @if (ventana(); as v) {
        @switch (v.vista) {
          @case ('elegir') {
            <div class="inv-choose">
              <h2 id="articulo-dialog-title">¿Qué quieres dar de alta?</h2>
              <button
                type="button"
                class="inv-choice"
                (click)="abrir({ vista: 'unidad', id: null, editar: true })"
              >
                <b>Unidad con código</b
                ><span
                  >Una unidad concreta (p. ej. un tambor TA7) de un artículo que lleva código.</span
                >
              </button>
              <button
                type="button"
                class="inv-choice"
                (click)="abrir({ vista: 'articulo', id: null, editar: true })"
              >
                <b>Artículo</b
                ><span
                  >Un artículo nuevo: por código (tambores, hábitos…) o por cantidad (escudos,
                  medallas…).</span
                >
              </button>
              <div class="inv-choose-actions">
                <button type="button" class="outline" (click)="dialogo.close()">Cancelar</button>
              </div>
            </div>
          }
          @case ('articulo') {
            <app-articulo-panel
              [articuloId]="$any(v).id"
              [abrirEnEdicion]="$any(v).editar"
              (changed)="load()"
              (created)="abrir({ vista: 'articulo', id: $event, editar: false })"
              (closed)="dialogo.close()"
            />
          }
          @case ('unidad') {
            <app-unidad-panel
              [unidadId]="$any(v).id"
              [abrirEnEdicion]="$any(v).editar"
              [articulos]="articulos()"
              (changed)="load()"
              (created)="abrir({ vista: 'unidad', id: $event, editar: false })"
              (verArticulo)="abrir({ vista: 'articulo', id: $event, editar: false })"
              (closed)="dialogo.close()"
            />
          }
        }
      }
    </dialog>
  </section>`,
  styles: [
    `
      .inv-filter {
        align-self: end;
        min-height: 44px;
      }
      .inv-table tbody tr {
        cursor: pointer;
      }
      .inv-table tbody tr:hover {
        background: #fffcfa;
      }
      .inv-open {
        padding: 0;
        border: 0;
        background: none;
        color: var(--color-brand);
        font: inherit;
        font-weight: 700;
        text-align: left;
        cursor: pointer;
      }
      .inv-open:hover {
        text-decoration: underline;
      }
      .inv-nocode {
        color: var(--muted);
      }
      .inv-sub,
      .inv-movil {
        display: none;
      }
      /* Móvil: código y artículo en la primera línea; grupo, ubicación y estado debajo, en pequeño */
      @media (max-width: 600px) {
        .inv-table tbody tr {
          flex-wrap: nowrap;
          align-items: baseline;
          gap: 10px;
          min-height: 40px;
        }
        .inv-table td.inv-col,
        .inv-table td.inv-sin-codigo {
          display: none;
        }
        .inv-table td:first-child {
          flex: none;
          min-width: 2.6em; /* los nombres quedan alineados aunque los códigos midan distinto */
          font-size: 16px;
          line-height: 1.5;
        }
        .inv-table td.inv-nombre {
          flex: 1 1 0;
          min-width: 0;
          color: var(--ink);
          font-size: 16px;
          font-weight: 600;
          line-height: 1.5;
        }
        .inv-table td.inv-sin-codigo + td.inv-nombre {
          font-size: 17px;
        }
        .inv-table td.inv-nombre .inv-movil {
          display: inline-flex;
          margin-left: 8px;
          padding: 1px 8px;
          font-size: 12px;
          vertical-align: 2px;
        }
        .inv-sub {
          display: block;
          margin-top: 2px;
          color: var(--muted);
          font-size: 13px;
          font-weight: 400;
          line-height: 1.4;
        }
      }
      .inv-dialog {
        width: min(820px, calc(100vw - 32px));
      }
      .inv-choose {
        display: grid;
        gap: 12px;
      }
      .inv-choose h2 {
        margin: 0 0 4px;
      }
      .inv-choice {
        display: grid;
        gap: 4px;
        padding: 16px 18px;
        border: 1px solid var(--border);
        border-radius: 18px;
        background: #fffdf8b3;
        color: var(--ink);
        text-align: left;
        cursor: pointer;
        font: inherit;
      }
      .inv-choice b {
        font-size: 16px;
      }
      .inv-choice span {
        color: var(--muted);
        font-size: 13px;
      }
      .inv-choice:hover,
      .inv-choice:focus-visible {
        border-color: var(--tint-border);
        background: var(--surface-solid);
      }
      .inv-choose-actions {
        display: flex;
        justify-content: flex-end;
      }
    `,
  ],
})
export class Inventario {
  private api = inject(AdminService);

  @ViewChild('dialogo') dialogo?: ElementRef<HTMLDialogElement>;

  readonly grupos = GRUPOS;
  readonly estados = ['disponible', 'prestado', 'roto', 'descatalogado'];
  articulos = signal<ArticuloResumen[]>([]);
  unidades = signal<Material[]>([]);
  loading = signal(true);
  error = signal('');
  busy = signal(false);
  confirmar = signal<string | null>(null);

  query = signal('');
  articulo = signal<number | null>(null);
  grupo = signal('');
  estado = signal('');
  soloConExistencias = signal(true);
  ventana = signal<Ventana | null>(null);

  filas = computed<Fila[]>(() => {
    const porId = new Map(this.articulos().map((a) => [a.id, a]));
    const unidades: Fila[] = this.unidades()
      .filter((u) => porId.get(u.articuloId)?.conCodigo)
      .map((u) => ({
        tipo: 'unidad',
        id: u.id,
        codigo: u.identificador,
        articuloId: u.articuloId,
        nombre: porId.get(u.articuloId)?.nombre ?? '',
        grupo: u.grupoEdad,
        ubicacion: u.ubicacion || null,
        estado: u.prestado ? 'prestado' : u.estado,
        existencias: u.estado === 'descatalogado' ? 0 : 1,
      }));
    const porCantidad: Fila[] = this.articulos()
      .filter((a) => !a.conCodigo)
      .map((a) => ({
        tipo: 'articulo',
        id: a.id,
        codigo: null,
        articuloId: a.id,
        nombre: a.nombre,
        grupo: a.grupoEdad,
        // En un solo sitio basta su nombre; repartidas, cuántas hay en cada uno.
        ubicacion:
          (a.ubicaciones ?? [])
            .map((r) => {
              const sitio = r.ubicacion || 'Sin ubicación';
              return a.ubicaciones.length > 1 ? `${sitio} (${r.cantidad})` : r.ubicacion;
            })
            .filter(Boolean)
            .join(', ') || null,
        estado: a.estado,
        existencias: a.existencias,
      }));
    return [...unidades, ...porCantidad].sort(
      (x, y) =>
        x.nombre.localeCompare(y.nombre, 'es') ||
        (x.codigo ?? '').localeCompare(y.codigo ?? '', 'es', { numeric: true }),
    );
  });

  filtradas = computed(() => {
    const q = this.query().trim().toLocaleLowerCase();
    return this.filas().filter(
      (f) =>
        (!this.soloConExistencias() || f.existencias > 0) &&
        (this.articulo() == null || f.articuloId === this.articulo()) &&
        (!this.grupo() || f.grupo === this.grupo()) &&
        (!this.estado() || f.estado === this.estado()) &&
        (!q || `${f.codigo ?? ''} ${f.nombre}`.toLocaleLowerCase().includes(q)),
    );
  });
  totalUnidades = computed(() => this.filas().filter((f) => f.tipo === 'unidad').length);
  prestadas = computed(() => this.filas().filter((f) => f.estado === 'prestado').length);

  constructor() {
    this.load();
  }

  load() {
    forkJoin({
      articulos: this.api.inventario(),
      unidades: this.api.list<Material>('materiales'),
    }).subscribe({
      next: ({ articulos, unidades }) => {
        this.articulos.set(articulos);
        this.unidades.set(unidades);
        this.loading.set(false);
        this.error.set('');
      },
      error: (e) => {
        this.loading.set(false);
        this.error.set(e.error?.detail || 'No se pudo cargar el inventario');
      },
    });
  }

  ver(f: Fila, editar = false) {
    this.abrir(
      f.tipo === 'unidad'
        ? { vista: 'unidad', id: f.id, editar }
        : { vista: 'articulo', id: f.id, editar },
    );
  }

  abrir(v: Ventana) {
    this.ventana.set(v);
    const d = this.dialogo?.nativeElement;
    if (d && !d.open) d.showModal();
  }

  /** Línea secundaria de la fila en el móvil: solo lo que tiene valor. */
  resumen(f: Fila) {
    return [
      f.grupo,
      f.ubicacion,
      f.tipo === 'articulo'
        ? `${f.existencias} ${f.existencias === 1 ? 'unidad' : 'unidades'}`
        : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  etiqueta(f: Fila) {
    return f.codigo ? `${f.codigo} (${f.nombre})` : f.nombre;
  }

  borrar(f: Fila) {
    this.busy.set(true);
    this.api.remove(f.tipo === 'unidad' ? 'materiales' : 'articulos', f.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirmar.set(null);
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.confirmar.set(null);
        this.error.set(e.error?.detail || `No se pudo borrar ${this.etiqueta(f)}.`);
      },
    });
  }
}
