import { ElegirUbicacion } from './elegir-ubicacion';
import { Component, EventEmitter, Input, OnChanges, Output, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { RepartoUbicaciones } from './reparto-ubicaciones';
import { FotosArticulo } from './fotos-articulo';
import {
  AdminService,
  Articulo,
  CatalogoOpcion,
  ESTADOS_ARTICULO,
  EventoInventario,
  GRUPOS,
  HistorialInventario,
  MovimientoNuevo,
  Socio,
  TipoMovimiento,
  today,
} from '../admin.service';

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const fechas = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** Trazos SVG (24×24) de cada tipo de evento del histórico. */
const ICONOS: Record<string, string> = {
  COMPRA: 'M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H6.2M9 20h.01M17 20h.01',
  DONACION: 'M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z',
  VENTA: 'M20 12V7l-5-4H8L4 7v5M4 12l8 9 8-9M4 12h16',
  BAJA: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  PRESTAMO: 'M5 12h14M13 6l6 6-6 6',
  DEVOLUCION: 'M19 12H5M11 6l-6 6 6 6',
  TRASLADO: 'M7 7h11l-3-3M17 17H6l3 3',
};

type Borrador = Omit<Articulo, 'id'>;
const VACIO: Borrador = {
  nombre: '',
  prefijo: '',
  requiereFianza: false,
  grupoEdad: null,
  estado: 'disponible',
  conCodigo: false,
};

/**
 * Ventana de un artículo del inventario.
 * - Ver (por defecto): información e histórico, solo lectura.
 * - Editar: los datos se vuelven campos editables y aparece el registro de movimientos.
 * Con articuloId = null es el alta de un artículo nuevo (directamente en edición).
 */
@Component({
  selector: 'app-articulo-panel',
  imports: [
    ElegirUbicacion,
    NgTemplateOutlet,
    FormsModule,
    RouterLink,
    RepartoUbicaciones,
    FotosArticulo,
  ],
  template: `
    <ng-template #cifras let-h>
      <div class="ap-stats" role="group" aria-label="Cifras">
        <div>
          <span>Existencias</span><strong>{{ h.articulo.existencias }}</strong>
        </div>
        <div>
          <span>Compras</span><strong>{{ eur(h.totalCompras) }}</strong>
        </div>
        <div>
          <span>Ventas</span><strong>{{ eur(h.totalVentas) }}</strong>
        </div>
      </div>
    </ng-template>

    @if (editing()) {
      <form class="ap-head" (ngSubmit)="guardar()" #af="ngForm">
        <div class="ap-fields">
          <p class="eyebrow" id="articulo-dialog-title">
            {{ articuloId ? 'Editar artículo' : 'Nuevo artículo' }}
          </p>
          <label class="ap-name"
            >Nombre<input
              name="nombre"
              [(ngModel)]="draft.nombre"
              required
              maxlength="100"
              autofocus
          /></label>
          <div class="ap-grid">
            <label
              >Grupo de edad
              <select name="grupo" [(ngModel)]="draft.grupoEdad">
                <option [ngValue]="null">Sin grupo</option>
                @for (g of grupos; track g) {
                  <option [ngValue]="g">{{ g }}</option>
                }
              </select>
            </label>
            <label
              >Estado
              <select name="estado" [(ngModel)]="draft.estado">
                @for (s of estados; track s) {
                  <option [ngValue]="s">{{ s }}</option>
                }
              </select>
            </label>
            <label
              >Prefijo<input
                name="prefijo"
                [(ngModel)]="draft.prefijo"
                required
                pattern="[A-Za-z]{1,10}"
                maxlength="10"
            /></label>
            <label class="admin-check"
              ><input type="checkbox" name="fianza" [(ngModel)]="draft.requiereFianza" />Requiere
              fianza al prestarlo</label
            >
            <label class="admin-check"
              ><input
                type="checkbox"
                name="codigo"
                [(ngModel)]="draft.conCodigo"
                [disabled]="tieneUnidades()"
              />Lleva código por unidad</label
            >
          </div>
          @if (tieneUnidades()) {
            <small class="ap-hint"
              >Tiene unidades con código, así que no puede pasar a llevarse por cantidad.</small
            >
          } @else {
            <small class="ap-hint"
              >Con código, cada unidad (TA1, TA2…) es una fila del inventario con su propio
              histórico. Sin código, se llevan existencias.</small
            >
          }
          @if (articleError()) {
            <p role="alert" class="admin-error">{{ articleError() }}</p>
          }
        </div>
        <div class="ap-buttons">
          <button type="button" class="outline" (click)="cancelar()">Cancelar</button>
          <button class="primary-btn" [disabled]="af.invalid || saving()">
            {{ articuloId ? 'Guardar' : 'Crear artículo' }}
          </button>
        </div>
      </form>
    } @else if (data(); as h) {
      <header class="ap-cab">
        <div>
          <p class="eyebrow">Artículo</p>
          <h2 id="articulo-dialog-title">
            {{ h.articulo.nombre }}
            <span class="status-pill" [attr.data-state]="h.articulo.estado">{{
              h.articulo.estado
            }}</span>
          </h2>
        </div>
        <div class="ap-buttons">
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
      @if (!h.articulo.conCodigo) {
        <ng-container [ngTemplateOutlet]="cifras" [ngTemplateOutletContext]="{ $implicit: h }" />
      }
      <section class="ap-card" aria-labelledby="ap-datos">
        <h3 id="ap-datos">Datos</h3>
        <dl class="ap-info">
          <div>
            <dt>Grupo de edad</dt>
            <dd>{{ h.articulo.grupoEdad || 'Sin grupo' }}</dd>
          </div>
          <div>
            <dt>Prefijo</dt>
            <dd>{{ h.articulo.prefijo }}</dd>
          </div>
          <div>
            <dt>Fianza al prestarlo</dt>
            <dd>{{ h.articulo.requiereFianza ? 'Sí' : 'No' }}</dd>
          </div>
          <div>
            <dt>Se lleva</dt>
            <dd>
              {{
                h.articulo.conCodigo
                  ? 'Por código (' + h.articulo.piezas + ' unidades)'
                  : 'Por cantidad'
              }}
            </dd>
          </div>
        </dl>
      </section>
    }

    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }

    @if (articuloId != null) {
      <app-fotos-articulo [articuloId]="articuloId" [editable]="editing()" />
    }

    @if (data()?.articulo?.conCodigo) {
      <p class="ap-empty">
        Este artículo se lleva por unidades con código: cada unidad aparece en el inventario con su
        propio histórico.
      </p>
    } @else if (data(); as h) {
      @if (editing()) {
        <ng-container [ngTemplateOutlet]="cifras" [ngTemplateOutletContext]="{ $implicit: h }" />
      }

      <app-reparto-ubicaciones
        [articuloId]="h.articulo.id"
        [reparto]="h.articulo.ubicaciones"
        [ubicaciones]="ubicaciones()"
        (movido)="cargar(); changed.emit()"
      />

      @if (editing()) {
        <section class="ap-section" aria-labelledby="ap-registrar">
          <h3 id="ap-registrar">Registrar movimiento</h3>
          <form class="admin-form" (ngSubmit)="registrar()" #f="ngForm">
            <div class="mov-tipos" role="radiogroup" aria-label="Tipo de movimiento">
              @for (t of tipos; track t.value) {
                <label class="mov-tipo" [class.on]="nuevo.tipo === t.value">
                  <input
                    type="radio"
                    name="tipo"
                    [value]="t.value"
                    [(ngModel)]="nuevo.tipo"
                    (ngModelChange)="ajustarUbicacion()"
                  />{{ t.label }}
                </label>
              }
            </div>
            <div class="admin-fields">
              <label
                >Fecha<input type="date" name="fecha" [(ngModel)]="nuevo.fecha" required
              /></label>
              <label
                >Cantidad<input
                  type="number"
                  name="cantidad"
                  min="1"
                  step="1"
                  [(ngModel)]="nuevo.cantidad"
                  required
              /></label>
              <label
                >{{ esSalida() ? 'Sale de' : 'Entra en' }}
                @if (esSalida()) {
                  <select name="ubicacionMov" [(ngModel)]="nuevo.ubicacion">
                    @for (r of h.articulo.ubicaciones; track r.ubicacion) {
                      <option [ngValue]="r.ubicacion">
                        {{ r.ubicacion || 'Sin ubicación' }} ({{ r.cantidad }})
                      </option>
                    }
                  </select>
                } @else {
                  <app-elegir-ubicacion
                    name="ubicacionMov"
                    [(ngModel)]="nuevo.ubicacion"
                    etiqueta="Entra en"
                  />
                }
              </label>
              @if (nuevo.tipo === 'COMPRA' || nuevo.tipo === 'VENTA') {
                <label
                  >Precio por unidad (€)
                  <input
                    type="number"
                    name="importe"
                    min="0"
                    step="0.01"
                    [(ngModel)]="nuevo.importeUnitario"
                    placeholder="Opcional"
                  />
                </label>
              }
              @if (nuevo.tipo === 'VENTA') {
                <label
                  >Socio que compra
                  <select name="socio" [(ngModel)]="nuevo.socioId">
                    <option [ngValue]="null">Otra persona…</option>
                    @for (s of socios(); track s.numeroSocio) {
                      <option [ngValue]="s.numeroSocio">{{ s.nombre }} {{ s.apellidos }}</option>
                    }
                  </select>
                </label>
              }
              @if (nuevo.tipo !== 'BAJA' && !(nuevo.tipo === 'VENTA' && nuevo.socioId)) {
                <label
                  >{{ contraparteLabel() }}
                  <input
                    name="contraparte"
                    [(ngModel)]="nuevo.contraparte"
                    maxlength="150"
                    [required]="nuevo.tipo === 'VENTA'"
                    [placeholder]="nuevo.tipo === 'VENTA' ? 'Nombre y apellidos' : 'Opcional'"
                  />
                </label>
              }
              <label class="mov-notas"
                >Notas
                <input
                  name="notas"
                  [(ngModel)]="nuevo.notas"
                  [placeholder]="nuevo.tipo === 'BAJA' ? 'Motivo: roto, perdido…' : 'Opcional'"
                />
              </label>
            </div>
            @if (nuevo.importeUnitario && nuevo.cantidad > 1) {
              <p class="mov-total">Total: {{ eur(nuevo.importeUnitario * nuevo.cantidad) }}</p>
            }
            @if (saveError()) {
              <p role="alert" class="admin-error">{{ saveError() }}</p>
            }
            <div class="admin-actions">
              <button class="outline" [disabled]="f.invalid || saving()">
                Registrar {{ tipoLabel().toLowerCase() }}
              </button>
            </div>
          </form>
        </section>
      }

      <section class="ap-section" aria-labelledby="ap-historico">
        <h3 id="ap-historico">Histórico</h3>
        @if (!h.eventos.length) {
          <p class="ap-empty">
            Aún no hay movimientos.
            @if (!editing()) {
              Pulsa «Editar» para registrar la primera compra o donación.
            }
          </p>
        }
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
                  @if (e.ubicacion && e.tipo !== 'TRASLADO') {
                    · {{ sale(e) ? 'desde' : 'en' }} {{ e.ubicacion }}
                  }
                  @if (e.prestamoId) {
                    ·
                    <a
                      [routerLink]="'/administracion/material/prestamos/' + e.prestamoId"
                      (click)="closed.emit()"
                      >Ver préstamo</a
                    >
                  }
                  @if (e.registradoPor) {
                    · registrado por {{ e.registradoPor }}
                  }
                </p>
                @if (e.notas) {
                  <p class="inv-note">{{ e.notas }}</p>
                }
              </div>
              <div class="inv-side">
                <span class="inv-amount" [class.in]="entra(e)" [class.out]="sale(e)">{{
                  delta(e)
                }}</span>
                @if (editing() && e.movimientoId) {
                  @if (confirmar() === e.movimientoId) {
                    <span class="row-actions">
                      <button
                        type="button"
                        class="icon-action danger"
                        (click)="borrar(e)"
                        [disabled]="saving()"
                        title="Confirmar borrado"
                        aria-label="Confirmar borrado del movimiento"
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
                    </span>
                  } @else {
                    <button
                      type="button"
                      class="icon-action danger"
                      (click)="confirmar.set(e.movimientoId)"
                      title="Borrar movimiento"
                      [attr.aria-label]="'Borrar movimiento: ' + texto(e)"
                    >
                      <svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
                    </button>
                  }
                }
              </div>
            </li>
          }
        </ol>
      </section>
    } @else if (articuloId != null && !error()) {
      <p role="status">Cargando…</p>
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 20px;
      }
      .ap-hint {
        color: var(--muted);
        font-size: 12px;
      }
      .ap-head {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 16px;
      }
      .ap-fields {
        flex: 1 1 320px;
        display: grid;
        gap: 12px;
        min-width: 0;
      }
      .ap-fields .eyebrow {
        margin: 0;
      }
      .ap-fields h2 {
        margin: 0;
        font-size: clamp(22px, 3vw, 28px);
        overflow-wrap: anywhere;
      }
      .ap-name input {
        font-size: 20px;
        font-weight: 700;
      }
      .ap-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr));
        gap: 12px;
        align-items: end;
      }
      /* Cabecera de la ficha: nombre y acciones en una línea, a la vista también al bajar */
      .ap-cab {
        position: sticky;
        top: -24px; /* el relleno de la ventana */
        z-index: 3;
        display: flex;
        align-items: center;
        gap: 12px;
        margin: -24px -24px 0;
        padding: 16px 16px 12px 24px;
        border-bottom: 1px solid var(--border);
        background: var(--surface-solid);
      }
      .ap-cab > div:first-child {
        flex: 1;
        min-width: 0;
      }
      .ap-cab .eyebrow {
        margin: 0;
      }
      .ap-cab h2 {
        margin: 0;
        font-size: clamp(20px, 3vw, 26px);
        line-height: 1.2;
        overflow-wrap: anywhere;
      }
      .ap-cab h2 .status-pill {
        margin-left: 6px;
        vertical-align: 4px;
        font-size: 12px;
      }
      /* Cada bloque de la ficha, en su tarjeta, como las cifras */
      .ap-card,
      app-fotos-articulo,
      app-reparto-ubicaciones,
      .ap-section {
        padding: 16px 18px;
        border: 1px solid var(--border);
        border-radius: var(--radius-control);
        background: var(--surface-soft);
      }
      .ap-card h3 {
        margin: 0 0 12px;
        font-size: 16px;
      }
      .ap-info {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 14px 20px;
        margin: 0;
      }
      .ap-info dt {
        color: var(--muted);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
      }
      .ap-info dd {
        margin: 4px 0 0;
        font-size: 16px;
        font-weight: 600;
      }
      .ap-stats {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
      }
      .ap-stats > div {
        display: grid;
        gap: 6px;
        padding: 16px 18px;
        border: 1px solid var(--border);
        border-radius: var(--radius-control);
        background: var(--surface-soft);
      }
      .ap-stats span {
        color: var(--muted);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
      }
      .ap-stats strong {
        font-size: 26px;
        line-height: 1.1;
        white-space: nowrap;
      }
      .ap-section h3 {
        margin: 0 0 12px;
        font-size: 16px;
      }
      .ap-empty {
        margin: 0;
        color: var(--muted);
        font-size: 13px;
      }
      .mov-tipos {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 14px;
      }
      .mov-tipo {
        position: relative;
        display: inline-flex !important;
        align-items: center;
        min-height: 40px;
        padding: 0 16px;
        border: 1px solid var(--border);
        border-radius: 999px;
        background: #fffdf8b3;
        cursor: pointer;
        font-weight: 600;
      }
      .mov-tipo input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
      .mov-tipo.on {
        background: var(--color-brand);
        border-color: var(--color-brand);
        color: #fff;
      }
      .mov-tipo:focus-within {
        outline: 2px solid var(--color-brand);
        outline-offset: 2px;
      }
      .mov-notas {
        grid-column: 1 / -1;
      }
      .mov-total {
        margin: 4px 0 0;
        font-weight: 700;
      }
      .inv-side {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      @media (max-width: 560px) {
        /* Las cifras, una por fila: etiqueta a la izquierda y número a la derecha */
        .ap-stats {
          grid-template-columns: minmax(0, 1fr);
          gap: 8px;
        }
        .ap-stats > div {
          grid-template-columns: minmax(0, 1fr) auto;
          align-items: center;
          gap: 12px;
          padding: 12px 14px;
        }
        .ap-stats strong {
          font-size: 20px;
        }
        .ap-info {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .ap-card,
        app-fotos-articulo,
        app-reparto-ubicaciones,
        .ap-section {
          padding: 14px;
        }
      }
    `,
  ],
})
export class ArticuloPanel implements OnChanges {
  private api = inject(AdminService);

  @Input() articuloId: number | null = null;
  /** Abrir directamente en edición (lápiz de la tabla). */
  @Input() abrirEnEdicion = false;
  @Output() changed = new EventEmitter<void>();
  @Output() created = new EventEmitter<number>();
  @Output() closed = new EventEmitter<void>();

  readonly grupos = GRUPOS;
  readonly estados = ESTADOS_ARTICULO;
  tieneUnidades = () =>
    !!this.data()?.articulo?.conCodigo && (this.data()?.articulo?.piezas ?? 0) > 0;
  data = signal<HistorialInventario | null>(null);
  socios = signal<Socio[]>([]);
  ubicaciones = signal<CatalogoOpcion[]>([]);
  editing = signal(false);
  error = signal('');
  saveError = signal('');
  articleError = signal('');
  saving = signal(false);
  confirmar = signal<number | null>(null);

  draft: Borrador = { ...VACIO };
  tipos: { value: TipoMovimiento; label: string }[] = [
    { value: 'COMPRA', label: 'Compra' },
    { value: 'VENTA', label: 'Venta' },
    { value: 'DONACION', label: 'Donación recibida' },
    { value: 'BAJA', label: 'Baja' },
  ];
  nuevo: MovimientoNuevo = this.vacio();

  constructor() {
    this.api
      .list<Socio>('socios')
      .subscribe({ next: (s) => this.socios.set(s), error: () => this.socios.set([]) });
    this.api.list<CatalogoOpcion>('catalogos/ubicaciones').subscribe({
      next: (u) => this.ubicaciones.set(u),
      error: () => this.ubicaciones.set([]),
    });
  }

  ngOnChanges() {
    this.error.set('');
    this.saveError.set('');
    this.articleError.set('');
    this.confirmar.set(null);
    this.nuevo = this.vacio();
    if (this.articuloId == null) {
      this.data.set(null);
      this.draft = { ...VACIO };
      this.editing.set(true);
    } else {
      this.editing.set(false);
      this.cargar(this.abrirEnEdicion);
    }
  }

  cargar(abrirEdicion = false) {
    if (this.articuloId == null) return;
    this.api.historial(this.articuloId).subscribe({
      next: (h) => {
        this.data.set(h);
        this.ajustarUbicacion();
        if (abrirEdicion) this.editar();
      },
      error: (e) => this.error.set(e.error?.detail || 'No se pudo cargar el artículo'),
    });
  }

  editar() {
    const a = this.data()?.articulo;
    if (!a) return;
    this.draft = {
      nombre: a.nombre,
      prefijo: a.prefijo,
      requiereFianza: a.requiereFianza,
      grupoEdad: a.grupoEdad,
      estado: a.estado,
      conCodigo: a.conCodigo,
    };
    this.articleError.set('');
    this.editing.set(true);
  }

  cancelar() {
    if (this.articuloId == null) this.closed.emit();
    else this.editing.set(false);
  }

  guardar() {
    this.saving.set(true);
    this.articleError.set('');
    const body = {
      ...this.draft,
      nombre: this.draft.nombre.trim(),
      prefijo: this.draft.prefijo.trim(),
    };
    this.api.save<Articulo>('articulos', this.articuloId, body).subscribe({
      next: (a) => {
        this.saving.set(false);
        this.changed.emit();
        if (this.articuloId == null) {
          this.created.emit(a.id);
        } else {
          this.editing.set(false);
          this.cargar();
        }
      },
      error: (e) => {
        this.saving.set(false);
        this.articleError.set(e.error?.detail || 'No se pudo guardar el artículo');
      },
    });
  }

  registrar() {
    if (this.articuloId == null) return;
    this.saving.set(true);
    this.saveError.set('');
    const venta = this.nuevo.tipo === 'VENTA';
    const conPrecio = venta || this.nuevo.tipo === 'COMPRA';
    const body: MovimientoNuevo = {
      ...this.nuevo,
      importeUnitario: conPrecio ? this.nuevo.importeUnitario || null : null,
      socioId: venta ? this.nuevo.socioId : null,
      contraparte: this.nuevo.tipo === 'BAJA' ? null : this.nuevo.contraparte?.trim() || null,
      notas: this.nuevo.notas?.trim() || null,
    };
    this.api.registrarMovimiento(this.articuloId, body).subscribe({
      next: () => {
        this.saving.set(false);
        this.nuevo = { ...this.vacio(), tipo: this.nuevo.tipo };
        this.cargar();
        this.changed.emit();
      },
      error: (e) => {
        this.saving.set(false);
        this.saveError.set(e.error?.detail || 'No se pudo registrar el movimiento');
      },
    });
  }

  borrar(e: EventoInventario) {
    if (!e.movimientoId) return;
    this.saving.set(true);
    this.api.borrarMovimiento(e.movimientoId).subscribe({
      next: () => {
        this.saving.set(false);
        this.confirmar.set(null);
        this.cargar();
        this.changed.emit();
      },
      error: (err) => {
        this.saving.set(false);
        this.confirmar.set(null);
        this.error.set(err.error?.detail || 'No se pudo borrar el movimiento');
      },
    });
  }

  esSalida = () => this.nuevo.tipo === 'VENTA' || this.nuevo.tipo === 'BAJA';
  /** Una salida solo puede partir de un sitio con existencias: si el elegido no las tiene, se pone el primero. */
  ajustarUbicacion() {
    const conStock = this.data()?.articulo.ubicaciones ?? [];
    if (this.esSalida() && !conStock.some((r) => r.ubicacion === this.nuevo.ubicacion))
      this.nuevo.ubicacion = conStock[0]?.ubicacion ?? null;
  }

  contraparteLabel() {
    return this.nuevo.tipo === 'VENTA'
      ? 'Comprador'
      : this.nuevo.tipo === 'COMPRA'
        ? 'Proveedor'
        : 'Donado por';
  }
  tipoLabel() {
    return this.tipos.find((t) => t.value === this.nuevo.tipo)?.label ?? '';
  }

  texto(e: EventoInventario): string {
    const uds = `${e.cantidad} ${e.cantidad === 1 ? 'unidad' : 'unidades'}`;
    const precio =
      e.importeUnitario != null
        ? e.cantidad > 1
          ? ` a ${this.eur(e.importeUnitario)} (${this.eur(e.importeTotal ?? 0)})`
          : ` por ${this.eur(e.importeUnitario)}`
        : '';
    switch (e.tipo) {
      case 'COMPRA':
        return `Compra de ${uds}${precio}${e.contraparte ? ' a ' + e.contraparte : ''}`;
      case 'VENTA':
        return `Venta de ${uds} a ${e.contraparte}${precio}`;
      case 'DONACION':
        return `Donación de ${uds}${e.contraparte ? ' de ' + e.contraparte : ''}`;
      case 'BAJA':
        return `Baja de ${uds}`;
      case 'TRASLADO':
        return `Cambio de ubicación de ${uds}: ${e.ubicacion || 'Sin ubicación'} → ${e.ubicacionDestino}`;
      case 'PRESTAMO':
        return `Préstamo a ${e.contraparte}`;
      case 'DEVOLUCION':
        return `Devolución de ${e.contraparte}`;
      default:
        return e.notas || e.tipo;
    }
  }

  delta(e: EventoInventario) {
    if (e.tipo === 'PRESTAMO') return 'sale';
    if (e.tipo === 'DEVOLUCION') return 'vuelve';
    if (e.tipo === 'TRASLADO') return `${e.cantidad}`;
    return (this.entra(e) ? '+' : '−') + e.cantidad;
  }
  entra = (e: EventoInventario) => e.tipo === 'COMPRA' || e.tipo === 'DONACION';
  sale = (e: EventoInventario) => e.tipo === 'VENTA' || e.tipo === 'BAJA';
  icono = (e: EventoInventario) => ICONOS[e.tipo];
  eur = (n: number) => euros.format(n);
  fecha = (iso: string) => fechas.format(new Date(iso + 'T00:00:00'));

  private vacio(): MovimientoNuevo {
    return {
      tipo: 'COMPRA',
      fecha: today(),
      cantidad: 1,
      importeUnitario: null,
      socioId: null,
      contraparte: null,
      notas: null,
      ubicacion: null,
    };
  }
}
