import { Component, ElementRef, Input, computed, forwardRef, inject, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Socio } from '../admin.service';

const sinTildes = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es');

const nombreCompleto = (s: Socio) => `${s.nombre} ${s.apellidos ?? ''}`.trim();

@Component({
  selector: 'app-elegir-socio',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ElegirSocio), multi: true },
  ],
  host: { '(focusout)': 'alSalir($event)' },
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
      [attr.aria-activedescendant]="abierta() ? idOpcion(activa()) : null"
      [placeholder]="textoElegido() || textoVacio"
      [disabled]="desactivado()"
      [value]="abierta() ? busqueda() : textoElegido()"
      (focus)="abrir()"
      (click)="abrir()"
      (input)="buscar($any($event.target).value)"
      (keydown)="tecla($event)"
    />
    @if (abierta()) {
      <ul class="es-lista" role="listbox" [id]="idLista" [attr.aria-label]="etiqueta">
        @for (opcion of opciones(); track opcion?.numeroSocio ?? 0; let i = $index) {
          <li
            role="option"
            [id]="idOpcion(i)"
            [class.activa]="activa() === i"
            [class.es-vacio]="!opcion"
            [attr.aria-selected]="valor() === (opcion?.numeroSocio ?? null)"
            (mousedown)="$event.preventDefault()"
            (click)="elegir(opcion)"
          >
            @if (opcion) {
              <span>{{ nombre(opcion) }}</span>
              @if (opcion.junta) {
                <small class="es-junta">Junta</small>
              }
            } @else {
              {{ textoVacio }}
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
  private static contador = 0;
  readonly idLista = `elegir-socio-${ElegirSocio.contador++}`;
  private host = inject(ElementRef<HTMLElement>);

  @Input() etiqueta = 'Socio';
  @Input() textoVacio = 'Elige un socio…';
  @Input() set socios(lista: Socio[] | null | undefined) {
    this.todos.set(lista ?? []);
  }

  private todos = signal<Socio[]>([]);
  private juntaPrimero = computed(() => [
    ...this.todos().filter((s) => s.junta),
    ...this.todos().filter((s) => !s.junta),
  ]);
  valor = signal<number | null>(null);
  busqueda = signal('');
  abierta = signal(false);
  activa = signal(0);
  desactivado = signal(false);
  nombre = nombreCompleto;

  textoElegido = computed(() => {
    const elegido = this.todos().find((s) => s.numeroSocio === this.valor());
    return elegido ? nombreCompleto(elegido) : '';
  });

  opciones = computed<(Socio | null)[]>(() => {
    const palabras = sinTildes(this.busqueda()).split(/\s+/).filter(Boolean);
    if (!palabras.length) return [null, ...this.juntaPrimero()];
    return this.juntaPrimero().filter((s) => {
      const nombre = sinTildes(nombreCompleto(s));
      return palabras.every((p) => nombre.includes(p));
    });
  });

  private onChange: (valor: number | null) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(valor: number | null) {
    this.valor.set(valor ?? null);
  }
  registerOnChange(fn: (valor: number | null) => void) {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void) {
    this.onTouched = fn;
  }
  setDisabledState(desactivado: boolean) {
    this.desactivado.set(desactivado);
  }

  idOpcion(i: number) {
    return `${this.idLista}-${i}`;
  }

  abrir() {
    if (this.abierta()) return;
    this.busqueda.set('');
    this.abierta.set(true);
    this.activa.set(
      Math.max(
        0,
        this.opciones().findIndex((s) => (s?.numeroSocio ?? null) === this.valor()),
      ),
    );
  }

  buscar(texto: string) {
    this.busqueda.set(texto);
    this.abierta.set(true);
    this.activa.set(0);
  }

  elegir(socio: Socio | null) {
    const valor = socio?.numeroSocio ?? null;
    this.valor.set(valor);
    this.onChange(valor);
    this.cerrar();
  }

  cerrar() {
    this.abierta.set(false);
    this.busqueda.set('');
    this.onTouched();
  }

  alSalir(e: FocusEvent) {
    if (!this.host.nativeElement.contains(e.relatedTarget as Node | null)) this.cerrar();
  }

  tecla(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!this.abierta()) return this.abrir();
      this.moverActiva(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter' && this.abierta()) {
      e.preventDefault();
      const opcion = this.opciones()[this.activa()];
      if (opcion !== undefined) this.elegir(opcion);
    } else if (e.key === 'Escape' && this.abierta()) {
      e.preventDefault();
      e.stopPropagation();
      this.cerrar();
    }
  }

  private moverActiva(paso: number) {
    const total = this.opciones().length;
    if (!total) return;
    this.activa.update((i) => (i + paso + total) % total);
    setTimeout(() =>
      document.getElementById(this.idOpcion(this.activa()))?.scrollIntoView({ block: 'nearest' }),
    );
  }
}
