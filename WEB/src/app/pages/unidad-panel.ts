import { Component, EventEmitter, Input, OnChanges, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { RastroUbicaciones } from './rastro-ubicaciones';
import { FotosArticulo } from './fotos-articulo';
import {
  AdminService,
  ArticuloResumen,
  CatalogoOpcion,
  ESTADOS_ARTICULO,
  EventoInventario,
  GRUPOS,
  HistorialUnidad,
  Material,
} from '../admin.service';

const fechas = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const ICONOS: Record<string, string> = {
  ALTA: 'M12 5v14M5 12h14',
  CAMBIO: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
  PRESTAMO: 'M5 12h14M13 6l6 6-6 6',
  DEVOLUCION: 'M19 12H5M11 6l-6 6 6 6',
};

interface Borrador {
  articuloId: number | null;
  identificador: string;
  grupoEdad: string;
  talla: string;
  estado: string;
  ubicacion: string;
  notas: string;
}

/**
 * Ventana de una unidad con código (TA1…): ver (solo lectura) con su histórico, y Editar para cambiar sus datos.
 * Con unidadId = null es el alta de una unidad nueva.
 */
@Component({
  selector: 'app-unidad-panel',
  imports: [FormsModule, RouterLink, RastroUbicaciones, FotosArticulo],
  template: `
    @if (editing()) {
      <form class="up-head" (ngSubmit)="guardar()" #uf="ngForm">
        <div class="up-fields">
          <p class="eyebrow" id="articulo-dialog-title">
            {{ unidadId ? 'Editar unidad' : 'Nueva unidad con código' }}
          </p>
          <div class="up-grid">
            <label
              >Artículo
              <select
                name="articulo"
                [(ngModel)]="draft.articuloId"
                required
                [disabled]="!!unidadId"
              >
                <option [ngValue]="null" disabled>Elige un artículo</option>
                @for (a of articulosConCodigo; track a.id) {
                  <option [ngValue]="a.id">{{ a.nombre }}</option>
                }
              </select>
            </label>
            <label
              >Código
              <input
                name="codigo"
                [(ngModel)]="draft.identificador"
                maxlength="50"
                [placeholder]="unidadId ? '' : 'Automático'"
              />
            </label>
            <label
              >Grupo de edad
              <select name="grupo" [(ngModel)]="draft.grupoEdad" required>
                @for (g of grupos; track g) {
                  <option [ngValue]="g">{{ g }}</option>
                }
              </select>
            </label>
            <label>Talla<input name="talla" [(ngModel)]="draft.talla" maxlength="50" /></label>
            <label
              >Estado
              <select name="estado" [(ngModel)]="draft.estado">
                @for (s of estados; track s) {
                  <option [ngValue]="s">{{ s }}</option>
                }
              </select>
            </label>
            <label
              >Ubicación
              <select name="ubicacion" [(ngModel)]="draft.ubicacion">
                <option value="">Sin ubicación</option>
                @for (u of ubicaciones(); track u.id) {
                  <option [ngValue]="u.nombre">{{ u.nombre }}</option>
                }
              </select>
            </label>
            <label class="up-wide"
              >Notas<input name="notas" [(ngModel)]="draft.notas" maxlength="10000"
            /></label>
          </div>
          @if (!articulosConCodigo.length && !unidadId) {
            <small class="up-hint"
              >Ningún artículo lleva código por unidad. Crea o edita un artículo y marca «Lleva
              código por unidad».</small
            >
          }
          @if (saveError()) {
            <p role="alert" class="admin-error">{{ saveError() }}</p>
          }
        </div>
        <div class="up-buttons">
          <button type="button" class="outline" (click)="cancelar()">Cancelar</button>
          <button class="primary-btn" [disabled]="uf.invalid || saving()">
            {{ unidadId ? 'Guardar' : 'Crear unidad' }}
          </button>
        </div>
      </form>
    } @else if (data(); as h) {
      <header class="up-head">
        <div class="up-fields">
          <p class="eyebrow">{{ h.articulo }}</p>
          <h2 id="articulo-dialog-title">{{ h.unidad.identificador }}</h2>
          <dl class="up-info">
            <div>
              <dt>Artículo</dt>
              <dd>{{ h.articulo }}</dd>
            </div>
            <div>
              <dt>Grupo de edad</dt>
              <dd>{{ h.unidad.grupoEdad }}</dd>
            </div>
            <div>
              <dt>Talla</dt>
              <dd>{{ h.unidad.talla || '—' }}</dd>
            </div>
            <div>
              <dt>Estado</dt>
              <dd>
                <span
                  class="status-pill"
                  [attr.data-state]="h.unidad.prestado ? 'prestado' : h.unidad.estado"
                  >{{ h.unidad.prestado ? 'prestado' : h.unidad.estado }}</span
                >
              </dd>
            </div>
            <div>
              <dt>Ubicación</dt>
              <dd>{{ h.unidad.ubicacion || '—' }}</dd>
            </div>
            @if (h.unidad.notas) {
              <div class="up-wide">
                <dt>Notas</dt>
                <dd>{{ h.unidad.notas }}</dd>
              </div>
            }
          </dl>
        </div>
        <div class="up-buttons">
          <button type="button" class="outline" (click)="verArticulo.emit(h.unidad.articuloId)">
            Ver artículo
          </button>
          <button type="button" class="primary-btn" (click)="editar()">Editar</button>
          <button
            type="button"
            class="icon-action"
            (click)="closed.emit()"
            title="Cerrar"
            aria-label="Cerrar"
          >
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      </header>

      <app-fotos-articulo [articuloId]="h.unidad.articuloId" [titulo]="'Fotos de ' + h.articulo" />

      <app-rastro-ubicaciones [tramos]="h.ubicaciones" />

      <section aria-labelledby="up-historico">
        <h3 id="up-historico" class="up-h3">Histórico</h3>
        <ol class="inv-timeline">
          @for (e of h.eventos; track $index) {
            <li class="inv-event" [attr.data-tipo]="e.tipo">
              <span class="inv-icon" aria-hidden="true"
                ><svg viewBox="0 0 24 24"><path [attr.d]="icono(e)" /></svg
              ></span>
              <div>
                <p class="inv-main">{{ texto(e) }}</p>
                <p class="inv-meta">
                  {{ fecha(e.fecha) }}
                  @if (e.prestamoId) {
                    ·
                    <a
                      [routerLink]="'/administracion/material/prestamos/' + e.prestamoId"
                      (click)="closed.emit()"
                      >Préstamo #{{ e.prestamoId }}</a
                    >
                  }
                  @if (e.registradoPor) {
                    · {{ e.registradoPor }}
                  }
                </p>
                @if (e.tipo === 'CAMBIO' && e.notas) {
                  <p class="inv-note">{{ e.notas }}</p>
                }
              </div>
            </li>
          } @empty {
            <li class="up-hint">Sin movimientos registrados.</li>
          }
        </ol>
      </section>
    }
    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 20px;
      }
      .up-head {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 16px;
      }
      .up-fields {
        flex: 1 1 320px;
        display: grid;
        gap: 12px;
        min-width: 0;
      }
      .up-fields .eyebrow {
        margin: 0;
      }
      .up-fields h2 {
        margin: 0;
        font-size: clamp(22px, 3vw, 28px);
      }
      .up-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr));
        gap: 12px;
      }
      .up-info {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr));
        gap: 10px 16px;
        margin: 0;
      }
      .up-info dt {
        color: var(--muted);
        font-size: 12px;
      }
      .up-info dd {
        margin: 2px 0 0;
        font-weight: 600;
        overflow-wrap: anywhere;
      }
      .up-wide {
        grid-column: 1 / -1;
      }
      .up-buttons {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
      }
      .up-hint {
        color: var(--muted);
        font-size: 12px;
      }
      .up-h3 {
        margin: 0 0 12px;
        font-size: 16px;
      }
    `,
  ],
})
export class UnidadPanel implements OnChanges {
  private api = inject(AdminService);

  @Input() unidadId: number | null = null;
  @Input() abrirEnEdicion = false;
  @Input() articulos: ArticuloResumen[] = [];
  @Output() changed = new EventEmitter<void>();
  @Output() created = new EventEmitter<number>();
  @Output() closed = new EventEmitter<void>();
  @Output() verArticulo = new EventEmitter<number>();

  readonly grupos = GRUPOS;
  readonly estados = ESTADOS_ARTICULO;
  data = signal<HistorialUnidad | null>(null);
  ubicaciones = signal<CatalogoOpcion[]>([]);
  editing = signal(false);
  error = signal('');
  saveError = signal('');
  saving = signal(false);
  draft: Borrador = this.vacio();

  get articulosConCodigo() {
    return this.articulos.filter((a) => a.conCodigo);
  }

  constructor() {
    this.api.list<CatalogoOpcion>('catalogos/ubicaciones').subscribe({
      next: (u) => this.ubicaciones.set(u),
      error: () => this.ubicaciones.set([]),
    });
  }

  ngOnChanges() {
    this.error.set('');
    this.saveError.set('');
    if (this.unidadId == null) {
      this.data.set(null);
      this.draft = this.vacio();
      this.editing.set(true);
    } else {
      this.editing.set(false);
      this.cargar(this.abrirEnEdicion);
    }
  }

  cargar(abrirEdicion = false) {
    if (this.unidadId == null) return;
    this.api.unidad(this.unidadId).subscribe({
      next: (h) => {
        this.data.set(h);
        if (abrirEdicion) this.editar();
      },
      error: (e) => this.error.set(e.error?.detail || 'No se pudo cargar la unidad'),
    });
  }

  editar() {
    const u = this.data()?.unidad;
    if (!u) return;
    this.draft = {
      articuloId: u.articuloId,
      identificador: u.identificador,
      grupoEdad: u.grupoEdad,
      talla: u.talla || '',
      estado: u.estado,
      ubicacion: u.ubicacion || '',
      notas: u.notas || '',
    };
    this.saveError.set('');
    this.editing.set(true);
  }

  cancelar() {
    if (this.unidadId == null) this.closed.emit();
    else this.editing.set(false);
  }

  guardar() {
    this.saving.set(true);
    this.saveError.set('');
    const body = {
      articuloId: this.draft.articuloId,
      identificador: this.draft.identificador.trim() || null,
      grupoEdad: this.draft.grupoEdad,
      talla: this.draft.talla.trim() || null,
      estado: this.draft.estado,
      ubicacion: this.draft.ubicacion || null,
      notas: this.draft.notas.trim() || null,
    };
    this.api.save<Material>('materiales', this.unidadId, body).subscribe({
      next: (m) => {
        this.saving.set(false);
        this.changed.emit();
        if (this.unidadId == null) {
          this.created.emit(m.id);
        } else {
          this.editing.set(false);
          this.cargar();
        }
      },
      error: (e) => {
        this.saving.set(false);
        this.saveError.set(e.error?.detail || 'No se pudo guardar la unidad');
      },
    });
  }

  texto(e: EventoInventario) {
    switch (e.tipo) {
      case 'ALTA':
        return 'Alta en el inventario';
      case 'CAMBIO':
        return 'Datos modificados';
      case 'PRESTAMO':
        return `Prestado a ${e.contraparte}`;
      case 'DEVOLUCION':
        return `Devuelto por ${e.contraparte}`;
      default:
        return e.tipo;
    }
  }
  icono = (e: EventoInventario) => ICONOS[e.tipo] ?? ICONOS['CAMBIO'];
  fecha = (iso: string) => fechas.format(new Date(iso + 'T00:00:00'));

  private vacio(): Borrador {
    return {
      articuloId: null,
      identificador: '',
      grupoEdad: 'Adulto',
      talla: '',
      estado: 'bueno',
      ubicacion: '',
      notas: '',
    };
  }
}
