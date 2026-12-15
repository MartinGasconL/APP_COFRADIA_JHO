import { Component, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AdminService, Adjunto, CatalogoOpcion, Socio, today } from '../admin.service';
import { Apunte, ApunteNuevo, FormaPago, GastosService, TipoApunte } from '../gastos.service';
import { TemporadaService, fechaLarga } from '../temporada.service';

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
type Quien = 'SOCIO' | 'COMERCIO' | 'OTRO';
const MAXIMO = 20 * 1024 * 1024;

/** Pestaña «Gastos» de una temporada: dinero que entra (abonos) y que sale (gastos), con justificantes. */
@Component({
  imports: [FormsModule],
  template: `<section class="admin-workspace">
    <div class="gas-actions">
      <button type="button" class="outline" (click)="nuevo('ABONO')" [disabled]="!temporadaId()">
        Nuevo abono
      </button>
      <button
        type="button"
        class="primary-btn"
        (click)="nuevo('GASTO')"
        [disabled]="!temporadaId()"
      >
        Nuevo gasto
      </button>
    </div>

    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }

    <div class="admin-stats">
      <div class="stat-card">
        <span>Abonos</span><strong class="gas-in">{{ eur(totales().abonos) }}</strong>
      </div>
      <div class="stat-card">
        <span>Gastos</span><strong class="gas-out">{{ eur(totales().gastos) }}</strong>
      </div>
      <div class="stat-card">
        <span>Saldo</span>
        <strong>{{ eur(totales().abonos - totales().gastos) }}</strong>
        <small
          >Efectivo {{ eur(totales().efectivo) }} · Transferencia
          {{ eur(totales().transferencia) }}</small
        >
      </div>
    </div>

    <section class="glass-panel admin-panel" aria-label="Gastos y abonos">
      <div class="admin-filters">
        <label
          >Buscar
          <input
            type="search"
            [ngModel]="query()"
            (ngModelChange)="query.set($event)"
            placeholder="Título, descripción o nombre"
          />
        </label>
        <label
          >Tipo
          <select [ngModel]="tipo()" (ngModelChange)="tipo.set($event)">
            <option value="">Todos</option>
            <option value="GASTO">Gastos</option>
            <option value="ABONO">Abonos</option>
          </select>
        </label>
        <label
          >Forma de pago
          <select [ngModel]="pago()" (ngModelChange)="pago.set($event)">
            <option value="">Todas</option>
            <option value="EFECTIVO">Efectivo</option>
            <option value="TRANSFERENCIA">Transferencia</option>
          </select>
        </label>
      </div>

      @if (loading()) {
        <p role="status">Cargando…</p>
      } @else {
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Concepto</th>
                <th>Pago</th>
                <th>Justificantes</th>
                <th class="gas-num">Importe</th>
                <th><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              @for (a of filtrados(); track a.id) {
                <tr>
                  <td class="gas-corto">{{ fecha(a.fecha) }}</td>
                  <td class="gas-concepto">
                    <b>{{ a.titulo }}</b>
                    <small>{{ a.tipo === 'GASTO' ? 'A' : 'De' }} {{ nombre(a) }}</small>
                    @if (a.descripcion) {
                      <small class="gas-desc">{{ a.descripcion }}</small>
                    }
                  </td>
                  <td class="gas-corto">{{ nombrePago(a.formaPago) }}</td>
                  <td [class.gas-vacio]="!a.adjuntos.length">
                    @for (f of a.adjuntos; track f.id) {
                      <a class="gas-file" [href]="api.ver(f)" target="_blank" rel="noopener">{{
                        f.nombre
                      }}</a>
                    } @empty {
                      —
                    }
                  </td>
                  <td
                    class="gas-num"
                    [class.gas-in]="a.tipo === 'ABONO'"
                    [class.gas-out]="a.tipo === 'GASTO'"
                  >
                    <strong>{{ a.tipo === 'ABONO' ? '+' : '−' }}{{ eur(a.importe) }}</strong>
                  </td>
                  <td>
                    <span class="row-actions">
                      @if (confirmar() === a.id) {
                        <button
                          type="button"
                          class="icon-action danger"
                          (click)="borrar(a)"
                          title="Confirmar borrado"
                          [attr.aria-label]="'Confirmar borrado de ' + a.titulo"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M5 12l5 5L20 7" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          class="icon-action"
                          (click)="confirmar.set(null)"
                          title="Cancelar"
                          aria-label="Cancelar"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M6 6l12 12M18 6L6 18" />
                          </svg>
                        </button>
                      } @else {
                        <button
                          type="button"
                          class="icon-action"
                          (click)="editar(a)"
                          title="Editar"
                          [attr.aria-label]="'Editar ' + a.titulo"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          class="icon-action danger"
                          (click)="confirmar.set(a.id)"
                          title="Borrar"
                          [attr.aria-label]="'Borrar ' + a.titulo"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                          </svg>
                        </button>
                      }
                    </span>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6">
                    {{
                      apuntes().length
                        ? 'No hay resultados con estos filtros.'
                        : 'Aún no hay gastos ni abonos en esta temporada.'
                    }}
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
      class="admin-dialog gas-dialog"
      aria-labelledby="gas-titulo"
      (cancel)="guardando() && $event.preventDefault()"
      (close)="abierto.set(false)"
    >
      @if (abierto()) {
        <h2 id="gas-titulo">
          {{ id ? 'Editar' : 'Nuevo' }} {{ draft.tipo === 'GASTO' ? 'gasto' : 'abono' }}
        </h2>
        <form (ngSubmit)="guardar()" #f="ngForm">
          <div class="admin-fields">
            <label class="gas-wide"
              >Título<input
                name="titulo"
                [(ngModel)]="draft.titulo"
                required
                maxlength="150"
                autofocus
            /></label>
            <label
              >Importe (€)<input
                type="number"
                name="importe"
                inputmode="decimal"
                min="0.01"
                step="0.01"
                [(ngModel)]="draft.importe"
                required
            /></label>
            <label
              >Fecha<input type="date" name="fecha" [(ngModel)]="draft.fecha" required
            /></label>
            <label
              >Tipo
              <select name="tipo" [(ngModel)]="draft.tipo">
                <option value="GASTO">Gasto</option>
                <option value="ABONO">Abono</option>
              </select>
            </label>
            <label
              >Forma de pago
              <select name="formaPago" [(ngModel)]="draft.formaPago">
                <option value="EFECTIVO">Efectivo</option>
                <option value="TRANSFERENCIA">Transferencia</option>
              </select>
            </label>
            <fieldset class="gas-wide gas-quien">
              <legend>{{ draft.tipo === 'GASTO' ? 'Pagado a' : 'Recibido de' }}</legend>
              <div class="gas-opciones">
                @for (q of quienes; track q.valor) {
                  <label [class.on]="quien() === q.valor"
                    ><input
                      type="radio"
                      name="quien"
                      [value]="q.valor"
                      [ngModel]="quien()"
                      (ngModelChange)="quien.set($event)"
                    />{{ q.nombre }}</label
                  >
                }
              </div>
              @switch (quien()) {
                @case ('SOCIO') {
                  <select name="socio" aria-label="Socio" [(ngModel)]="draft.socioId" required>
                    <option [ngValue]="null">Elige un socio…</option>
                    @for (s of socios(); track s.numeroSocio) {
                      <option [ngValue]="s.numeroSocio">{{ s.nombre }} {{ s.apellidos }}</option>
                    }
                  </select>
                }
                @case ('COMERCIO') {
                  <!-- El alta de un comercio ocupa el sitio del desplegable: sin otra ventana encima. -->
                  @if (nuevoComercio() === null) {
                    <div class="gas-fila">
                      <select
                        name="comercio"
                        aria-label="Comercio"
                        [(ngModel)]="draft.comercio"
                        required
                      >
                        <option [ngValue]="null">Elige un comercio…</option>
                        @for (c of comercios(); track c.id) {
                          <option [ngValue]="c.nombre">{{ c.nombre }}</option>
                        }
                      </select>
                      <button
                        type="button"
                        class="outline"
                        (click)="nuevoComercio.set('')"
                        aria-label="Añadir comercio"
                      >
                        Añadir
                      </button>
                    </div>
                  } @else {
                    <div class="gas-fila">
                      <input
                        #campoComercio
                        aria-label="Nombre del nuevo comercio"
                        placeholder="Nombre del comercio"
                        maxlength="100"
                        [ngModel]="nuevoComercio()"
                        (ngModelChange)="nuevoComercio.set($event)"
                        [ngModelOptions]="{ standalone: true }"
                        (keydown.enter)="$event.preventDefault(); anadirComercio()"
                        (keydown.escape)="
                          $event.preventDefault(); $event.stopPropagation(); nuevoComercio.set(null)
                        "
                      />
                      <button
                        type="button"
                        class="primary-btn"
                        (click)="anadirComercio()"
                        [disabled]="!nuevoComercio()!.trim() || guardando()"
                        aria-label="Guardar comercio"
                      >
                        Añadir
                      </button>
                      <button
                        type="button"
                        class="outline"
                        (click)="nuevoComercio.set(null)"
                        aria-label="Cancelar comercio nuevo"
                      >
                        Cancelar
                      </button>
                    </div>
                  }
                }
                @case ('OTRO') {
                  <input
                    name="contraparte"
                    aria-label="Nombre"
                    placeholder="Persona, entidad…"
                    maxlength="150"
                    [(ngModel)]="draft.contraparte"
                    required
                  />
                }
              }
            </fieldset>
            <label class="gas-wide"
              >Descripción<textarea
                name="descripcion"
                rows="3"
                [(ngModel)]="draft.descripcion"
                maxlength="10000"
                placeholder="Opcional"
              ></textarea>
            </label>
          </div>

          <section class="gas-files" aria-labelledby="gas-just">
            <div class="gas-files-head">
              <h3 id="gas-just">Justificantes</h3>
              <label class="gas-add"
                >Añadir foto o PDF
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  (change)="elegir($event)"
              /></label>
            </div>
            <ul>
              @for (a of actuales(); track a.id) {
                <li>
                  <a [href]="api.ver(a)" target="_blank" rel="noopener">{{ a.nombre }}</a>
                  <button
                    type="button"
                    class="outline"
                    (click)="quitar(a)"
                    [attr.aria-label]="'Quitar ' + a.nombre"
                  >
                    Quitar
                  </button>
                </li>
              }
              @for (p of pendientes(); track p) {
                <li>
                  <span>{{ p.name }}</span>
                  <button
                    type="button"
                    class="outline"
                    (click)="descartar(p)"
                    [attr.aria-label]="'Quitar ' + p.name"
                  >
                    Quitar
                  </button>
                </li>
              }
            </ul>
            @if (!actuales().length && !pendientes().length) {
              <p>Foto del tique o factura en PDF (máx. 20 MB cada una).</p>
            }
          </section>

          @if (formError()) {
            <p role="alert" class="admin-error">{{ formError() }}</p>
          }
          <div class="admin-actions">
            <button
              type="button"
              class="outline"
              (click)="dialogo.close()"
              [disabled]="guardando()"
            >
              Cancelar
            </button>
            <button
              class="primary-btn"
              [disabled]="
                f.invalid || guardando() || (quien() === 'COMERCIO' && nuevoComercio() !== null)
              "
            >
              {{ guardando() ? 'Guardando…' : 'Guardar' }}
            </button>
          </div>
        </form>
      }
    </dialog>
  </section>`,
  styles: [
    `
      .gas-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 10px;
      }
      .stat-card small,
      td small {
        display: block;
        color: var(--muted);
        font-size: 12px;
        font-weight: 400;
      }
      .stat-card small {
        grid-column: 1 / -1;
      }
      .gas-desc {
        white-space: pre-line;
      }
      .gas-corto {
        white-space: nowrap;
      }
      .gas-num {
        text-align: right;
        white-space: nowrap;
      }
      .gas-in {
        color: #166534;
      }
      .gas-out {
        color: #b91c1c;
      }
      td a.gas-file {
        display: flex !important;
        min-height: 28px !important;
        font-size: 13px;
      }
      .gas-dialog {
        width: min(640px, calc(100vw - 32px));
      }
      .gas-dialog .admin-fields {
        grid-template-columns: 1fr 1fr;
      }
      .gas-wide {
        grid-column: 1 / -1;
      }
      .gas-quien {
        display: grid;
        gap: 10px;
        min-width: 0;
        margin: 0;
        padding: 0;
        border: 0;
      }
      .gas-quien legend {
        margin-bottom: 8px;
        padding: 0;
        font-size: 14px;
        font-weight: 700;
      }
      .gas-opciones,
      .gas-fila {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .gas-opciones label {
        position: relative;
        display: inline-flex;
        align-items: center;
        min-height: 40px;
        padding: 0 16px;
        border: 1px solid var(--border);
        border-radius: 999px;
        cursor: pointer;
      }
      .gas-opciones label.on {
        border-color: var(--color-brand);
        background: var(--color-brand);
        color: #fff;
      }
      .gas-opciones label:focus-within {
        outline: 2px solid var(--color-brand);
        outline-offset: 2px;
      }
      .gas-opciones input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
      .gas-fila > :is(select, input) {
        flex: 1 1 200px;
        width: auto;
      }
      .gas-files {
        margin-top: 18px;
        padding: 14px 16px;
        border: 1px solid var(--border);
        border-radius: 16px;
      }
      .gas-files-head,
      .gas-files li {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .gas-files h3 {
        margin: 0;
        font-size: 15px;
      }
      .gas-files p {
        margin: 10px 0 0;
        color: var(--muted);
        font-size: 13px;
      }
      .gas-files ul {
        display: grid;
        gap: 8px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .gas-files li:first-child {
        margin-top: 12px;
      }
      .gas-files li > :first-child {
        min-width: 0;
        overflow-wrap: anywhere;
        font-size: 14px;
      }
      .gas-files li a {
        color: var(--color-brand);
        font-weight: 600;
      }
      .gas-add {
        position: relative;
        display: inline-flex !important;
        align-items: center;
        min-height: 40px;
        padding: 0 14px;
        border: 1px solid var(--border);
        border-radius: 999px;
        color: var(--color-brand);
      }
      .gas-add input {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        min-height: 0;
        opacity: 0;
        cursor: pointer;
      }
      .gas-add:focus-within {
        outline: 2px solid var(--color-brand);
        outline-offset: 2px;
      }
      @media (max-width: 600px) {
        /* Concepto arriba; debajo, importe, fecha, pago y justificantes */
        td.gas-concepto {
          order: -2;
          flex: 1 0 100%;
          font-size: 16px;
        }
        td.gas-num {
          order: -1;
          font-size: 16px;
        }
        td.gas-corto:first-child {
          flex: none;
          font-size: 14px;
        }
        td.gas-vacio {
          display: none;
        }
        .gas-dialog .admin-fields {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class Gastos {
  readonly api = inject(GastosService);
  private admin = inject(AdminService);
  @ViewChild('dialogo') dialogo!: ElementRef<HTMLDialogElement>;

  temporadaId = signal<number | null>(null);
  apuntes = signal<Apunte[]>([]);
  socios = signal<Socio[]>([]);
  comercios = signal<CatalogoOpcion[]>([]);
  readonly quienes: { valor: Quien; nombre: string }[] = [
    { valor: 'SOCIO', nombre: 'Socio' },
    { valor: 'COMERCIO', nombre: 'Comercio' },
    { valor: 'OTRO', nombre: 'Otro' },
  ];
  quien = signal<Quien>('COMERCIO');
  /** Nombre que se está escribiendo para un comercio nuevo; null = se muestra el desplegable. */
  nuevoComercio = signal<string | null>(null);
  @ViewChild('campoComercio') set campoComercio(campo: ElementRef<HTMLInputElement> | undefined) {
    campo?.nativeElement.focus();
  }
  loading = signal(true);
  error = signal('');
  confirmar = signal<number | null>(null);
  query = signal('');
  tipo = signal<TipoApunte | ''>('');
  pago = signal<FormaPago | ''>('');

  abierto = signal(false);
  guardando = signal(false);
  formError = signal('');
  id: number | null = null;
  draft: ApunteNuevo = this.vacio('GASTO');
  /** Justificantes ya subidos, por subir y por quitar: todo se aplica al guardar. */
  actuales = signal<Adjunto[]>([]);
  pendientes = signal<File[]>([]);
  private quitados: number[] = [];

  /** De toda la temporada, sin filtros. Se suma en céntimos para no arrastrar decimales. */
  totales = computed(() => {
    const suma = (apuntes: Apunte[], conSigno = false) =>
      apuntes.reduce(
        (n, a) => n + Math.round(a.importe * 100) * (conSigno && a.tipo === 'GASTO' ? -1 : 1),
        0,
      ) / 100;
    const todos = this.apuntes();
    return {
      abonos: suma(todos.filter((a) => a.tipo === 'ABONO')),
      gastos: suma(todos.filter((a) => a.tipo === 'GASTO')),
      efectivo: suma(
        todos.filter((a) => a.formaPago === 'EFECTIVO'),
        true,
      ),
      transferencia: suma(
        todos.filter((a) => a.formaPago === 'TRANSFERENCIA'),
        true,
      ),
    };
  });
  filtrados = computed(() => {
    const q = this.query().trim().toLocaleLowerCase();
    return this.apuntes().filter(
      (a) =>
        (!this.tipo() || a.tipo === this.tipo()) &&
        (!this.pago() || a.formaPago === this.pago()) &&
        `${a.titulo} ${a.descripcion ?? ''} ${this.nombre(a)}`.toLocaleLowerCase().includes(q),
    );
  });

  eur = (n: number) => euros.format(n);
  fecha = fechaLarga;
  nombre = (a: Apunte) => a.socioNombre ?? a.comercio ?? a.contraparte ?? '';
  nombrePago = (p: FormaPago) => (p === 'EFECTIVO' ? 'Efectivo' : 'Transferencia');

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('temporada');
    inject(TemporadaService)
      .detalle(!id || id === 'actual' ? 'actual' : Number(id))
      .subscribe({
        next: (t) => {
          this.temporadaId.set(t.id);
          this.cargar();
        },
        error: () => this.loading.set(false), // el aviso lo da la ficha de la temporada
      });
    this.admin
      .list<Socio>('socios')
      .subscribe({ next: (s) => this.socios.set(s), error: () => this.socios.set([]) });
    this.admin.list<CatalogoOpcion>('catalogos/comercios').subscribe({
      next: (c) => this.comercios.set(c),
      error: () => this.comercios.set([]),
    });
  }

  cargar() {
    this.api.lista(this.temporadaId()!).subscribe({
      next: (a) => {
        this.apuntes.set(a);
        this.loading.set(false);
        this.error.set('');
      },
      error: (e) => {
        this.loading.set(false);
        this.error.set(e.error?.detail || 'No se pudieron cargar los gastos');
      },
    });
  }

  nuevo(tipo: TipoApunte) {
    this.abrir(null, this.vacio(tipo), []);
  }

  editar(a: Apunte) {
    const { tipo, fecha, titulo, descripcion, importe, formaPago, socioId, comercio, contraparte } =
      a;
    this.abrir(
      a.id,
      { tipo, fecha, titulo, descripcion, importe, formaPago, socioId, comercio, contraparte },
      a.adjuntos,
    );
  }

  private abrir(id: number | null, draft: ApunteNuevo, adjuntos: Adjunto[]) {
    this.id = id;
    this.draft = draft;
    // Lo habitual: los gastos son en comercios y los abonos, de socios.
    this.quien.set(
      draft.socioId
        ? 'SOCIO'
        : draft.comercio
          ? 'COMERCIO'
          : draft.contraparte
            ? 'OTRO'
            : draft.tipo === 'GASTO'
              ? 'COMERCIO'
              : 'SOCIO',
    );
    this.nuevoComercio.set(null);
    this.actuales.set(adjuntos);
    this.pendientes.set([]);
    this.quitados = [];
    this.formError.set('');
    this.abierto.set(true);
    this.dialogo.nativeElement.showModal();
  }

  elegir(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    const grande = files.find((f) => f.size > MAXIMO);
    this.formError.set(grande ? `«${grande.name}» supera los 20 MB.` : '');
    this.pendientes.update((p) => [...p, ...files.filter((f) => f.size <= MAXIMO)]);
  }
  descartar(f: File) {
    this.pendientes.update((p) => p.filter((x) => x !== f));
  }
  quitar(a: Adjunto) {
    this.quitados.push(a.id);
    this.actuales.update((l) => l.filter((x) => x.id !== a.id));
  }

  anadirComercio() {
    const nombre = this.nuevoComercio()?.trim();
    if (!nombre || this.guardando()) return;
    const elegir = (c: string) => {
      this.draft.comercio = c;
      this.nuevoComercio.set(null);
    };
    // Si ya está en la lista, se elige en vez de dar error por repetido.
    const igual = this.comercios().find(
      (c) => c.nombre.toLocaleLowerCase() === nombre.toLocaleLowerCase(),
    );
    if (igual) return elegir(igual.nombre);
    this.guardando.set(true);
    this.formError.set('');
    this.admin.save<CatalogoOpcion>('catalogos/comercios', null, { nombre }).subscribe({
      next: (c) => {
        this.guardando.set(false);
        this.comercios.update((l) =>
          [...l, c].sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')),
        );
        elegir(c.nombre);
      },
      error: (e) => {
        this.guardando.set(false);
        this.formError.set(e.error?.detail || 'No se pudo añadir el comercio');
      },
    });
  }

  async guardar() {
    this.guardando.set(true);
    this.formError.set('');
    let guardado = false;
    try {
      const a = await firstValueFrom(
        this.api.guardar(this.temporadaId()!, this.id, {
          ...this.draft,
          titulo: this.draft.titulo.trim(),
          descripcion: this.draft.descripcion?.trim() || null,
          socioId: this.quien() === 'SOCIO' ? this.draft.socioId : null,
          comercio: this.quien() === 'COMERCIO' ? this.draft.comercio : null,
          contraparte: this.quien() === 'OTRO' ? this.draft.contraparte : null,
        }),
      );
      // Ya existe: si falla un archivo, reintentar no crea otro apunte ni repite los subidos.
      this.id = a.id;
      guardado = true;
      while (this.quitados.length) {
        await firstValueFrom(this.api.quitarAdjunto(this.quitados[0]), { defaultValue: null });
        this.quitados.shift();
      }
      for (const f of this.pendientes()) {
        const subido = await firstValueFrom(this.api.subir(a.id, f));
        this.descartar(f);
        this.actuales.update((l) => [...l, subido]);
      }
      this.dialogo.nativeElement.close();
    } catch (e) {
      const detalle = (e as { error?: { detail?: string } }).error?.detail;
      this.formError.set(
        guardado
          ? `Los datos se han guardado, pero falló un justificante${detalle ? ` (${detalle})` : ''}. Pulsa Guardar para reintentarlo.`
          : detalle || 'No se pudo guardar',
      );
    } finally {
      this.guardando.set(false);
      if (guardado) this.cargar();
    }
  }

  borrar(a: Apunte) {
    this.api.borrar(a.id).subscribe({
      next: () => {
        this.confirmar.set(null);
        this.cargar();
      },
      error: (e) => {
        this.confirmar.set(null);
        this.error.set(e.error?.detail || 'No se pudo borrar');
      },
    });
  }

  private vacio(tipo: TipoApunte): ApunteNuevo {
    return {
      tipo,
      fecha: today(),
      titulo: '',
      descripcion: null,
      importe: null,
      formaPago: 'EFECTIVO',
      socioId: null,
      comercio: null,
      contraparte: null,
    };
  }
}
