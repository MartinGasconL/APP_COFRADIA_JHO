import {
  Component,
  ElementRef,
  Injectable,
  Input,
  computed,
  forwardRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Observable, of, tap } from 'rxjs';
import { AdminService, CatalogoOpcion } from '../admin.service';

/** Ubicaciones del catálogo, compartidas: una añadida en un formulario aparece en todos. */
@Injectable({ providedIn: 'root' })
export class Ubicaciones {
  private api = inject(AdminService);
  readonly lista = signal<CatalogoOpcion[]>([]);
  private cargada = false;

  cargar() {
    if (this.cargada) return;
    this.cargada = true;
    this.api.list<CatalogoOpcion>('catalogos/ubicaciones').subscribe({
      next: (l) => this.lista.set(l),
      error: () => (this.cargada = false),
    });
  }

  /** Da de alta una ubicación; si ya existe (sin distinguir mayúsculas), devuelve la existente. */
  anadir(nombre: string): Observable<CatalogoOpcion> {
    const igual = this.lista().find(
      (u) => u.nombre.toLocaleLowerCase() === nombre.toLocaleLowerCase(),
    );
    if (igual) return of(igual);
    return this.api
      .save<CatalogoOpcion>('catalogos/ubicaciones', null, { nombre })
      .pipe(
        tap((u) =>
          this.lista.update((l) =>
            [...l, u].sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')),
          ),
        ),
      );
  }
}

/**
 * Desplegable de ubicaciones cuya primera opción es «Nueva ubicación»: se escribe en el sitio del desplegable,
 * sin salir del formulario ni abrir otra ventana, y queda elegida.
 * Se usa como cualquier campo: <app-elegir-ubicacion name="x" [(ngModel)]="..." etiqueta="..." />
 */
@Component({
  selector: 'app-elegir-ubicacion',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ElegirUbicacion), multi: true },
  ],
  template: `
    @if (nueva() === null) {
      <select
        #lista
        [attr.aria-label]="etiqueta"
        [disabled]="desactivado()"
        (change)="cambio(lista)"
        (blur)="tocado()"
      >
        <option [value]="NUEVA">+ Nueva ubicación…</option>
        <option value="" [selected]="!valor()">{{ textoVacio }}</option>
        @if (valor() && !enLista()) {
          <option [value]="valor()" selected>{{ valor() }}</option>
        }
        @for (u of opciones(); track u.id) {
          <option [value]="u.nombre" [selected]="u.nombre === valor()">{{ u.nombre }}</option>
        }
      </select>
    } @else {
      <input
        #campo
        aria-label="Nombre de la nueva ubicación"
        placeholder="Nombre de la nueva ubicación"
        maxlength="100"
        enterkeyhint="done"
        [value]="nueva()"
        (input)="nueva.set($any($event.target).value)"
        (keydown.enter)="$event.preventDefault(); guardar()"
        (keydown.escape)="$event.preventDefault(); $event.stopPropagation(); cancelar()"
      />
      <button
        type="button"
        class="primary-btn"
        (click)="guardar()"
        [disabled]="!nueva()!.trim() || guardando()"
      >
        {{ guardando() ? 'Guardando…' : 'Guardar ubicación' }}
      </button>
      <button
        type="button"
        class="icon-action"
        (click)="cancelar()"
        title="Volver a la lista"
        aria-label="Volver a la lista de ubicaciones"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    }
    @if (error()) {
      <small role="alert" class="eu-error">{{ error() }}</small>
    }
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      :host > select {
        flex: 1 1 100%;
        width: auto;
        min-width: 0;
      }
      :host > button {
        flex: none;
      }
      :host > .primary-btn {
        flex: 1 1 0;
        min-width: 0;
        padding-inline: 12px;
        white-space: nowrap;
      }
      :host > input {
        box-sizing: border-box;
        flex: 1 1 100%;
        width: auto;
        min-width: 0;
      }
      .eu-error {
        flex: 1 0 100%;
        color: var(--status-danger);
      }
    `,
  ],
})
export class ElegirUbicacion implements ControlValueAccessor {
  private ubicaciones = inject(Ubicaciones);

  /** Nombre del campo para el lector de pantalla (el texto de su etiqueta). */
  @Input() etiqueta = '';
  /** Texto de la opción vacía. */
  @Input() textoVacio = 'Sin ubicación';
  /** Valor que se guarda cuando no hay ubicación (algunos formularios usan '' y otros null). */
  @Input() vacio: string | null = null;
  /** Ubicación que no se ofrece (el origen de un traslado). */
  @Input() set excluir(v: string | null | undefined) {
    this.excluida.set(v ?? null);
  }

  private excluida = signal<string | null>(null);
  opciones = computed(() => this.ubicaciones.lista().filter((u) => u.nombre !== this.excluida()));
  valor = signal<string | null>(null);
  enLista = computed(() => this.opciones().some((u) => u.nombre === this.valor()));
  nueva = signal<string | null>(null);
  guardando = signal(false);
  desactivado = signal(false);
  error = signal('');
  private campo = viewChild<ElementRef<HTMLInputElement>>('campo');
  private host = inject(ElementRef<HTMLElement>);

  private onChange: (v: string | null) => void = () => {};
  tocado: () => void = () => {};

  constructor() {
    this.ubicaciones.cargar();
  }

  writeValue(v: string | null) {
    this.valor.set(v || null);
  }
  registerOnChange(fn: (v: string | null) => void) {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void) {
    this.tocado = fn;
  }
  setDisabledState(d: boolean) {
    this.desactivado.set(d);
  }

  readonly NUEVA = '\u0000nueva';

  /** La primera opción no es una ubicación: abre el campo para escribir una nueva. */
  cambio(lista: HTMLSelectElement) {
    if (lista.value === this.NUEVA) {
      lista.value = this.valor() ?? '';
      this.empezar();
    } else this.elegir(lista.value);
  }

  elegir(nombre: string) {
    this.valor.set(nombre || null);
    this.onChange(nombre || this.vacio);
  }

  empezar() {
    this.error.set('');
    this.nueva.set('');
    setTimeout(() => this.campo()?.nativeElement.focus());
  }

  cancelar() {
    this.nueva.set(null);
    this.error.set('');
    setTimeout(() => this.host.nativeElement.querySelector('select')?.focus());
  }

  guardar() {
    const nombre = this.nueva()?.trim();
    if (!nombre || this.guardando()) return;
    this.guardando.set(true);
    this.error.set('');
    this.ubicaciones.anadir(nombre).subscribe({
      next: (u) => {
        this.guardando.set(false);
        this.nueva.set(null);
        this.elegir(u.nombre);
        setTimeout(() => this.host.nativeElement.querySelector('select')?.focus());
      },
      error: (e) => {
        this.guardando.set(false);
        this.error.set(e.error?.detail || 'No se pudo añadir la ubicación');
      },
    });
  }
}
