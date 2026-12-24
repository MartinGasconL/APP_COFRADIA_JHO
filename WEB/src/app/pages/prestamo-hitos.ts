import {
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { Adjunto, AdminService, Hito, Material, Prestamo, TipoHito, today } from '../admin.service';
import { fechaLarga } from '../temporada.service';

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const MAXIMO = 20 * 1024 * 1024;

interface Paso {
  tipo: TipoHito;
  titulo: string;
  accion: string;
  /** Entrega o devolución de material: piden su estado por escrito. */
  material: boolean;
  /** Solo la entrega exige fotos; en la devolución son opcionales. */
  fotos: boolean;
}

/**
 * Cronograma de un préstamo con sus cuatro hitos, que pueden darse en distinto orden: entrega del material, pago de la fianza, devolución del
 * material y devolución de la fianza. El registro de cada uno se abre dentro de su propio paso.
 */
@Component({
  selector: 'app-prestamo-hitos',
  imports: [FormsModule],
  template: `<section class="glass-panel admin-panel" aria-labelledby="hitos-titulo">
    <h2 id="hitos-titulo">Seguimiento</h2>
    @if (bloqueado) {
      <p class="hito-aviso">Guarda los cambios del préstamo antes de registrar un paso.</p>
    }
    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }
    @if (prestamo(); as p) {
      <ol class="hitos">
        @for (paso of orden(); track paso.tipo) {
          <li [class.hecho]="completo(paso.tipo)" [attr.data-paso]="paso.tipo">
            <div class="hito-cab">
              <span class="hito-marca" aria-hidden="true">{{
                completo(paso.tipo) ? '✓' : $index + 1
              }}</span>
              <div class="hito-titulo">
                <h3>{{ paso.titulo }}</h3>
                <small>{{ resumen(paso.tipo) }}</small>
              </div>
              @if (disponible(paso.tipo) && abierto() !== paso.tipo) {
                <button
                  type="button"
                  class="outline"
                  (click)="abrir(paso.tipo)"
                  [disabled]="bloqueado"
                  [attr.aria-label]="paso.accion"
                >
                  Registrar
                </button>
              }
            </div>

            @for (h of delTipo(paso.tipo); track h.id) {
              <div class="hito-dato">
                <p class="hito-meta">
                  <b>{{ h.fecha ? fecha(h.fecha) : 'Sin fecha' }}</b>
                  @if (h.importe) {
                    · {{ eur(h.importe) }}
                  }
                  @if (h.piezas.length) {
                    · {{ codigos(h) }}
                  }
                  @if (h.registradoPor) {
                    · por {{ h.registradoPor }}
                  }
                </p>
                @if (h.texto) {
                  <p class="hito-texto">{{ h.texto }}</p>
                } @else if (paso.material) {
                  <p class="hito-aviso">Sin descripción ni fotos: es anterior a este registro.</p>
                }
                @if (h.fotos.length) {
                  <ul class="hito-fotos">
                    @for (f of h.fotos; track f.id) {
                      <li>
                        <a
                          [href]="url(f)"
                          target="_blank"
                          rel="noopener"
                          [attr.aria-label]="'Ver foto ' + f.nombre"
                          ><img [src]="url(f)" [alt]="f.nombre" loading="lazy"
                        /></a>
                      </li>
                    }
                  </ul>
                }
                @if (confirmar() === h.id) {
                  <p class="hito-deshacer">
                    Se borrará este registro{{ h.fotos.length ? ' y sus fotos' : '' }}.
                    <button type="button" (click)="deshacer(h)" [disabled]="guardando()">
                      Deshacer
                    </button>
                    <button type="button" (click)="confirmar.set(null)">No</button>
                  </p>
                } @else {
                  <p class="hito-deshacer">
                    <button
                      type="button"
                      (click)="confirmar.set(h.id)"
                      [disabled]="bloqueado"
                      [attr.aria-label]="'Deshacer: ' + paso.titulo"
                    >
                      Deshacer
                    </button>
                  </p>
                }
              </div>
            }

            @if (abierto() === paso.tipo) {
              <form class="hito-form" #f="ngForm" (ngSubmit)="guardar()">
                <div class="admin-fields">
                  <label
                    >Fecha<input
                      type="date"
                      name="fechaHito"
                      [(ngModel)]="datos.fecha"
                      [min]="paso.tipo === 'DEVOLUCION' ? p.fechaPrestamo || '' : ''"
                      required
                  /></label>
                  @if (!paso.material) {
                    <label
                      >Importe (€)<input
                        type="number"
                        name="importeHito"
                        inputmode="decimal"
                        min="0.01"
                        step="0.01"
                        [(ngModel)]="datos.importe"
                        required
                    /></label>
                  }
                </div>
                @if (paso.material && pendientes(paso.tipo).length > 1) {
                  <fieldset class="hito-piezas">
                    <legend>
                      {{
                        paso.tipo === 'ENTREGA' ? 'Piezas que se entregan' : 'Piezas que devuelve'
                      }}
                    </legend>
                    @for (id of pendientes(paso.tipo); track id) {
                      <label class="admin-check"
                        ><input
                          type="checkbox"
                          [checked]="elegidas().includes(id)"
                          (change)="alternar(id)"
                        />{{ codigo(id) }}</label
                      >
                    }
                  </fieldset>
                }
                <label
                  >{{ paso.material ? 'Estado del material' : 'Notas'
                  }}<textarea
                    name="textoHito"
                    rows="3"
                    maxlength="10000"
                    [(ngModel)]="datos.texto"
                    [required]="paso.material"
                    [placeholder]="
                      paso.material ? 'Golpes, roces, qué falta… o que está perfecto' : 'Opcional'
                    "
                  ></textarea>
                </label>
                <div>
                  <!-- Aparte del selector, que en Android solo abre la galería -->
                  <label class="hito-subir solo-tactil"
                    >📷 Hacer foto
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      (change)="elegir($event)"
                  /></label>
                  <label class="hito-subir"
                    >Añadir fotos
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      (change)="elegir($event)"
                  /></label>
                  @if (paso.fotos && !fotos().length) {
                    <small class="hito-pista">Hace falta al menos una.</small>
                  }
                  <ul class="hito-fotos">
                    @for (x of fotos(); track x.url) {
                      <li>
                        <img [src]="x.url" [alt]="x.file.name" />
                        <button
                          type="button"
                          (click)="quitar(x)"
                          [attr.aria-label]="'Quitar foto ' + x.file.name"
                        >
                          ×
                        </button>
                      </li>
                    }
                  </ul>
                </div>
                @if (formError()) {
                  <p role="alert" class="admin-error">{{ formError() }}</p>
                }
                <div class="admin-actions">
                  <button type="button" class="outline" (click)="cerrar()" [disabled]="guardando()">
                    Cancelar
                  </button>
                  <button
                    class="primary-btn"
                    [disabled]="
                      f.invalid ||
                      guardando() ||
                      (paso.fotos && !fotos().length) ||
                      (paso.material && (!elegidas().length || !datos.texto.trim()))
                    "
                  >
                    {{ guardando() ? 'Guardando…' : paso.accion }}
                  </button>
                </div>
              </form>
            }
          </li>
        }
      </ol>
    } @else if (!error()) {
      <p role="status">Cargando…</p>
    }
  </section>`,
  styles: [
    `
      h2 {
        margin: 0 0 18px;
      }
      .hitos {
        display: grid;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .hitos > li {
        position: relative;
        padding: 0 0 22px 46px;
      }
      .hitos > li:last-child {
        padding-bottom: 0;
      }
      /* Línea que une los pasos */
      .hitos > li:not(:last-child)::before {
        content: '';
        position: absolute;
        top: 36px;
        bottom: 4px;
        left: 15px;
        width: 2px;
        background: var(--border);
      }
      .hitos > li.hecho:not(:last-child)::before {
        background: #16653466;
      }
      .hito-cab {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 44px;
      }
      .hito-marca {
        position: absolute;
        top: 6px;
        left: 0;
        display: grid;
        place-items: center;
        width: 32px;
        height: 32px;
        border: 2px solid var(--border);
        border-radius: 50%;
        background: var(--surface-solid);
        color: var(--muted);
        font-weight: 700;
      }
      .hecho .hito-marca {
        border-color: #166534;
        background: #166534;
        color: #fff;
      }
      .hito-titulo {
        flex: 1;
        min-width: 0;
      }
      .hito-titulo h3 {
        margin: 0;
        font-size: 16px;
      }
      .hito-titulo small,
      .hito-aviso,
      .hito-pista {
        color: var(--muted);
        font-size: 13px;
        font-weight: 400;
      }
      .hito-pista {
        display: block;
      }
      .hito-dato {
        margin-top: 8px;
        padding: 12px 14px;
        border: 1px solid var(--border);
        border-radius: 14px;
        background: #fffdf8b3;
      }
      .hito-dato p {
        margin: 0;
        overflow-wrap: anywhere;
      }
      .hito-meta {
        font-size: 13px;
      }
      .hito-dato .hito-texto {
        margin-top: 6px;
        white-space: pre-line;
      }
      .hito-dato .hito-deshacer {
        margin-top: 6px;
        font-size: 13px;
      }
      .hito-deshacer button {
        min-height: 32px;
        padding: 0 10px 0 0;
        border: 0;
        background: none;
        color: var(--color-brand);
        font: inherit;
        text-decoration: underline;
        cursor: pointer;
      }
      .hito-deshacer button:disabled {
        opacity: 0.5;
      }
      .hito-fotos {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin: 10px 0 0;
        padding: 0;
        list-style: none;
      }
      .hito-fotos:empty {
        display: none;
      }
      .hito-fotos li {
        position: relative;
      }
      .hito-fotos img {
        display: block;
        width: 84px;
        height: 84px;
        border: 1px solid var(--border);
        border-radius: 12px;
        object-fit: cover;
      }
      .hito-fotos button {
        position: absolute;
        top: -8px;
        right: -8px;
        width: 30px;
        height: 30px;
        padding: 0;
        border: 1px solid var(--border);
        border-radius: 50%;
        background: #fff;
        color: #b91c1c;
        font-size: 18px;
        line-height: 1;
        cursor: pointer;
      }
      .hito-form {
        display: grid;
        gap: 16px;
        margin-top: 10px;
        padding: 16px;
        border: 1px solid var(--tint-border);
        border-radius: 16px;
        background: #fffdf8b3;
      }
      .hito-piezas {
        display: flex;
        flex-wrap: wrap;
        gap: 0 18px;
        margin: 0;
        padding: 0;
        border: 0;
      }
      .hito-piezas legend {
        font-size: 14px;
        font-weight: 700;
      }
      .hito-subir {
        margin: 0 8px 8px 0;
        position: relative;
        display: inline-flex !important;
        align-items: center;
        min-height: 44px;
        padding: 0 16px;
        border: 1px solid var(--border);
        border-radius: 999px;
        background: var(--surface-solid);
        color: var(--color-brand);
      }
      .hito-subir input {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        min-height: 0;
        opacity: 0;
        cursor: pointer;
      }
      .hito-subir:focus-within {
        outline: 2px solid var(--color-brand);
        outline-offset: 2px;
      }
      @media (max-width: 600px) {
        /* El formulario usa todo el ancho del panel */
        .hito-form {
          margin-left: -46px;
          position: relative;
        }
        .hito-form .admin-actions > button {
          flex: 1;
        }
      }
    `,
  ],
})
export class PrestamoHitos implements OnInit, OnDestroy {
  private api = inject(AdminService);
  @Input({ required: true }) prestamoId!: number;
  @Input() materiales: Material[] = [];
  /** Hay cambios sin guardar en los datos del préstamo. */
  @Input() bloqueado = false;
  /** El préstamo tal como queda después de registrar o deshacer un paso. */
  @Output() cambio = new EventEmitter<Prestamo>();

  readonly pasos: Paso[] = [
    {
      tipo: 'ENTREGA',
      titulo: 'Entrega del material',
      accion: 'Registrar entrega',
      material: true,
      fotos: true,
    },
    {
      tipo: 'FIANZA_PAGADA',
      titulo: 'Fianza pagada',
      accion: 'Registrar pago',
      material: false,
      fotos: false,
    },
    {
      tipo: 'DEVOLUCION',
      titulo: 'Devolución del material',
      accion: 'Registrar devolución',
      material: true,
      fotos: false,
    },
    {
      tipo: 'FIANZA_DEVUELTA',
      titulo: 'Fianza devuelta',
      accion: 'Registrar devolución de fianza',
      material: false,
      fotos: false,
    },
  ];

  prestamo = signal<Prestamo | null>(null);
  hitos = signal<Hito[]>([]);
  error = signal('');
  abierto = signal<TipoHito | null>(null);
  guardando = signal(false);
  formError = signal('');
  confirmar = signal<number | null>(null);
  elegidas = signal<number[]>([]);
  fotos = signal<{ file: File; url: string }[]>([]);
  datos: { fecha: string; texto: string; importe: number | null } = this.vacio();

  fecha = fechaLarga;
  eur = (n: number) => euros.format(n);
  url = (a: Adjunto) => `${this.api.base}/adjuntos/${a.id}?ver=true`;

  ngOnInit() {
    this.cargar();
  }
  ngOnDestroy() {
    this.soltarFotos();
  }

  /** Se vuelve a llamar al guardar los datos del préstamo: pueden haber cambiado sus piezas. */
  cargar(avisar = false) {
    forkJoin({
      p: this.api.get<Prestamo>('prestamos', this.prestamoId),
      h: this.api.hitos(this.prestamoId),
    }).subscribe({
      next: ({ p, h }) => {
        this.prestamo.set(p);
        this.hitos.set(h);
        this.error.set('');
        if (avisar) this.cambio.emit(p);
      },
      error: (e) => this.error.set(e.error?.detail || 'No se pudo cargar el seguimiento'),
    });
  }

  delTipo = (t: TipoHito) => this.hitos().filter((h) => h.tipo === t);
  codigo = (id: number) => this.materiales.find((m) => m.id === id)?.identificador ?? `Pieza ${id}`;
  codigos = (h: Hito) => h.piezas.map((p) => p.identificador).join(', ');

  pendientes(t: TipoHito): number[] {
    const lineas = this.prestamo()?.lineas ?? [];
    return lineas
      .filter((l) => (t === 'ENTREGA' ? !l.fechaPrestamo : l.fechaPrestamo && !l.fechaDevolucion))
      .map((l) => l.materialId);
  }

  disponible(t: TipoHito) {
    const p = this.prestamo()!;
    if (t === 'FIANZA_PAGADA') return !p.fianzaPagada;
    if (t === 'FIANZA_DEVUELTA') return p.fianzaPagada && !p.fianzaDevuelta;
    return this.pendientes(t).length > 0;
  }

  completo(t: TipoHito) {
    const p = this.prestamo()!;
    if (t === 'FIANZA_PAGADA') return p.fianzaPagada;
    if (t === 'FIANZA_DEVUELTA') return p.fianzaDevuelta;
    if (t === 'ENTREGA') return p.lineas.length > 0 && p.lineas.every((l) => l.fechaPrestamo);
    return p.lineas.length > 0 && p.lineas.every((l) => l.fechaDevolucion);
  }

  /**
   * El cronograma se ordena por lo que ha pasado: primero los pasos completos, por fecha, y después los
   * pendientes. No hay un orden obligado: la fianza puede pagarse antes o devolverse con el material fuera.
   */
  orden = computed<Paso[]>(() => {
    if (!this.prestamo()) return this.pasos;
    let anterior = '';
    const hechos = this.pasos
      .filter((x) => this.completo(x.tipo))
      .map((paso) => {
        // Sin fecha (registros antiguos) se queda detrás del paso que suele ir antes.
        const ultimo = this.delTipo(paso.tipo)
          .map((h) => ({ fecha: h.fecha ?? anterior, id: h.id }))
          .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id)
          .at(-1) ?? { fecha: anterior, id: 0 };
        anterior = ultimo.fecha;
        return { paso, ...ultimo };
      })
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id)
      .map((x) => x.paso);
    return [...hechos, ...this.pasos.filter((x) => !hechos.includes(x))];
  });

  resumen(t: TipoHito) {
    const p = this.prestamo()!;
    if (this.completo(t)) return '';
    const codigos = this.pendientes(t)
      .map((id) => this.codigo(id))
      .join(', ');
    switch (t) {
      case 'ENTREGA':
        return `Pendiente: ${codigos}`;
      case 'FIANZA_PAGADA':
        return p.fianzaImporte ? `Pendiente: ${this.eur(p.fianzaImporte)}` : 'Sin fianza';
      case 'DEVOLUCION':
        return codigos ? `Pendiente: ${codigos}` : 'Después de la entrega';
      default:
        return p.fianzaPagada ? 'Pendiente' : 'Si se paga fianza';
    }
  }

  abrir(t: TipoHito) {
    this.soltarFotos();
    this.datos = this.vacio();
    if (t === 'FIANZA_PAGADA' || t === 'FIANZA_DEVUELTA')
      this.datos.importe = this.prestamo()!.fianzaImporte || null;
    else this.elegidas.set(this.pendientes(t));
    this.formError.set('');
    this.confirmar.set(null);
    this.abierto.set(t);
  }
  cerrar() {
    this.soltarFotos();
    this.abierto.set(null);
  }

  alternar(id: number) {
    this.elegidas.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  }

  elegir(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    const grande = files.find((f) => f.size > MAXIMO);
    this.formError.set(grande ? `«${grande.name}» supera los 20 MB.` : '');
    this.fotos.update((l) => [
      ...l,
      ...files
        .filter((f) => f.size <= MAXIMO)
        .map((file) => ({ file, url: URL.createObjectURL(file) })),
    ]);
    if (this.fotos().length > 10) {
      this.fotos()
        .slice(10)
        .forEach((x) => URL.revokeObjectURL(x.url));
      this.fotos.update((l) => l.slice(0, 10));
      this.formError.set('Como máximo 10 fotos cada vez.');
    }
  }
  quitar(x: { url: string }) {
    URL.revokeObjectURL(x.url);
    this.fotos.update((l) => l.filter((y) => y.url !== x.url));
  }
  private soltarFotos() {
    this.fotos().forEach((x) => URL.revokeObjectURL(x.url));
    this.fotos.set([]);
  }

  guardar() {
    const tipo = this.abierto();
    if (!tipo) return;
    const material = tipo === 'ENTREGA' || tipo === 'DEVOLUCION';
    this.guardando.set(true);
    this.formError.set('');
    this.api
      .registrarHito(
        this.prestamoId,
        {
          tipo,
          fecha: this.datos.fecha,
          texto: this.datos.texto.trim() || null,
          importe: material ? null : this.datos.importe,
          piezas: material ? this.elegidas() : [],
        },
        this.fotos().map((x) => x.file),
      )
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.cerrar();
          this.cargar(true);
        },
        error: (e) => {
          this.guardando.set(false);
          this.formError.set(e.error?.detail || 'No se pudo registrar');
        },
      });
  }

  deshacer(h: Hito) {
    this.guardando.set(true);
    this.api.deshacerHito(this.prestamoId, h.id).subscribe({
      next: () => {
        this.guardando.set(false);
        this.confirmar.set(null);
        this.cargar(true);
      },
      error: (e) => {
        this.guardando.set(false);
        this.confirmar.set(null);
        this.error.set(e.error?.detail || 'No se pudo deshacer');
      },
    });
  }

  private vacio() {
    return { fecha: today(), texto: '', importe: null };
  }
}
