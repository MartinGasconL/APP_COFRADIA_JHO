import { Component, ElementRef, Input, computed, forwardRef, inject, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Socio } from '../admin.service';

/** Sin mayúsculas ni tildes: «jose» encuentra a «José». */
const plano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es');

const nombreDe = (s: Socio) => `${s.nombre} ${s.apellidos ?? ''}`.trim();

/**
 * Desplegable de socios con buscador: se escribe parte del nombre o los apellidos y la lista se filtra.
 * Los socios de la junta salen siempre arriba.
 * Se usa como cualquier campo: <app-elegir-socio name="x" [(ngModel)]="..." [socios]="..." etiqueta="..." />
 */
@Component({
  selector: 'app-elegir-socio',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ElegirSocio), multi: true },
  ],
  host: { '(focusout)': 'salir($event)' },
  template: `
    <input
      type="search"
      role="combobox"
      autocomplete="off"
      enterkeyhint="search"
      aria-autocomplete="list"
      [attr.aria-label]="etiqueta"
      [attr.aria-expanded]="abierta()"
      [attr.aria-controls]="idLista"
      [attr.aria-activedescendant]="abierta() && activa() >= 0 ? idLista + '-' + activa() : null"
      [placeholder]="elegido() ? nombre(elegido()!) : textoVacio"
      [disabled]="desactivado()"
      [value]="abierta() ? busqueda() : elegido() ? nombre(elegido()!) : ''"
      (focus)="abrir()"
      (click)="abrir()"
      (input)="escribir($any($event.target).value)"
      (keydown)="tecla($event)"
    />
    @if (abierta()) {
      <ul class="es-lista" role="listbox" [id]="idLista" [attr.aria-label]="etiqueta">
        @if (!busqueda().trim()) {
          <li
            role="option"
            class="es-vacio"
            [id]="idLista + '-0'"
            [class.activa]="activa() === 0"
            [attr.aria-selected]="valor() === null"
            (mousedown)="$event.preventDefault()"
            (click)="elegir(null)"
          >
            {{ textoVacio }}
          </li>
        }
        @for (s of filtrados(); track s.numeroSocio; let i = $index) {
          <li
            role="option"
            [id]="idLista + '-' + (i + desfase())"
            [class.activa]="activa() === i + desfase()"
            [attr.aria-selected]="valor() === s.numeroSocio"
            (mousedown)="$event.preventDefault()"
            (click)="elegir(s)"
          >
            <span>{{ nombre(s) }}</span>
            @if (s.junta) {
              <small class="es-junta">Junta</small>
            }
          </li>
        } @empty {
          <li class="es-nada" aria-disabled="true">Ningún socio coincide con «{{ busqueda() }}»</li>
        }
      </ul>
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 4px;
        min-width: 0;
      }
      :host > input {
        box-sizing: border-box;
        width: 100%;
        min-width: 0;
      }
      .es-lista {
        max-height: 240px;
        margin: 0;
        padding: 4px;
        overflow-y: auto;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--surface-solid);
        list-style: none;
      }
      .es-lista li {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 6px;
        font-size: 14px;
        cursor: pointer;
      }
      .es-lista li.activa,
      .es-lista li[aria-selected='true'] {
        background: color-mix(in srgb, var(--color-brand) 12%, transparent);
      }
      .es-lista li[aria-selected='true'] {
        font-weight: 700;
      }
      .es-vacio,
      .es-nada,
      .es-junta {
        color: var(--muted);
      }
      .es-nada {
        cursor: default !important;
      }
      .es-junta {
        flex: none;
        font-size: 12px;
        font-weight: 600;
      }
    `,
  ],
})
export class ElegirSocio implements ControlValueAccessor {
  private static siguiente = 0;
  readonly idLista = `elegir-socio-${ElegirSocio.siguiente++}`;
  private host = inject(ElementRef<HTMLElement>);

  /** Nombre del campo para el lector de pantalla (el texto de su etiqueta). */
  @Input() etiqueta = 'Socio';
  /** Texto de la opción vacía. */
  @Input() textoVacio = 'Elige un socio…';
  @Input() set socios(v: Socio[] | null | undefined) {
    this.todos.set(v ?? []);
  }

  private todos = signal<Socio[]>([]);
  /** La junta arriba; el resto, en el orden en que llegan. */
  private ordenados = computed(() => {
    const l = this.todos();
    return [...l.filter((s) => s.junta), ...l.filter((s) => !s.junta)];
  });
  valor = signal<number | null>(null);
  elegido = computed(() => this.todos().find((s) => s.numeroSocio === this.valor()) ?? null);
  busqueda = signal('');
  abierta = signal(false);
  activa = signal(-1);
  desactivado = signal(false);
  filtrados = computed(() => {
    const palabras = plano(this.busqueda()).split(/\s+/).filter(Boolean);
    if (!palabras.length) return this.ordenados();
    return this.ordenados().filter((s) => {
      const texto = plano(nombreDe(s));
      return palabras.every((p) => texto.includes(p));
    });
  });
  /** Sin búsqueda, la primera opción es la vacía. */
  desfase = computed(() => (this.busqueda().trim() ? 0 : 1));
  nombre = nombreDe;

  private onChange: (v: number | null) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(v: number | null) {
    this.valor.set(v ?? null);
  }
  registerOnChange(fn: (v: number | null) => void) {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void) {
    this.onTouched = fn;
  }
  setDisabledState(d: boolean) {
    this.desactivado.set(d);
  }

  abrir() {
    if (this.abierta()) return;
    this.busqueda.set('');
    this.abierta.set(true);
    const i = this.ordenados().findIndex((s) => s.numeroSocio === this.valor());
    this.activa.set(i >= 0 ? i + 1 : 0);
  }

  escribir(texto: string) {
    this.busqueda.set(texto);
    this.abierta.set(true);
    this.activa.set(0);
  }

  elegir(s: Socio | null) {
    const v = s?.numeroSocio ?? null;
    this.valor.set(v);
    this.onChange(v);
    this.cerrar();
  }

  cerrar() {
    this.abierta.set(false);
    this.busqueda.set('');
    this.onTouched();
  }

  /** Al salir del campo (con el tabulador o pulsando fuera) se cierra sin cambiar el socio elegido. */
  salir(e: FocusEvent) {
    if (!this.host.nativeElement.contains(e.relatedTarget as Node | null)) this.cerrar();
  }

  tecla(e: KeyboardEvent) {
    const total = this.filtrados().length + this.desfase();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.abierta()) return this.abrir();
      if (!total) return;
      const paso = e.key === 'ArrowDown' ? 1 : -1;
      this.activa.update((i) => (i + paso + total) % total);
      this.verActiva();
    } else if (e.key === 'Enter') {
      // Dentro de un formulario, Intro elige el socio en vez de enviarlo.
      if (!this.abierta()) return;
      e.preventDefault();
      const i = this.activa() - this.desfase();
      if (i === -1) this.elegir(null);
      else if (this.filtrados()[i]) this.elegir(this.filtrados()[i]);
    } else if (e.key === 'Escape' && this.abierta()) {
      // Cierra la lista sin cerrar el diálogo que la contiene.
      e.preventDefault();
      e.stopPropagation();
      this.cerrar();
    }
  }

  private verActiva() {
    setTimeout(() =>
      this.host.nativeElement
        .querySelector(`#${this.idLista}-${this.activa()}`)
        ?.scrollIntoView({ block: 'nearest' }),
    );
  }
}
