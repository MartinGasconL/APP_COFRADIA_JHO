import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { AdminService } from '../admin.service';

interface Opcion {
  id: number;
  nombre: string;
  prefijo?: string;
  requiereFianza?: boolean;
  permiteDesfase?: boolean;
}
interface Seccion {
  key: string;
  titulo: string;
  descripcion: string;
  items: Opcion[];
  edit: Opcion;
}

@Component({
  imports: [FormsModule],
  template: `
    <section class="admin-workspace">
      <header class="admin-heading">
        <div>
          <p class="eyebrow">Configuración</p>
          <h1>Catálogo</h1>
          <p>Define las opciones disponibles en las fichas de material, socios y gastos.</p>
        </div>
      </header>
      @if (error()) {
        <p class="admin-error" role="alert">{{ error() }}</p>
      }
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
      @if (loading()) {
        <p role="status">Cargando catálogos…</p>
      }
      @if (!loading() && !ready()) {
        <button class="outline" (click)="load()">Reintentar</button>
      }
      @if (ready()) {
        @for (s of sections; track s.key) {
          <section class="glass-panel admin-panel" [attr.aria-label]="s.titulo">
            <h2>{{ s.titulo }}</h2>
            <p>{{ s.descripcion }}</p>
            <div class="admin-catalog">
              @for (o of s.items; track o.id) {
                <div class="admin-catalog-item">
                  <span
                    ><b>{{ o.nombre }}</b>
                    @if (s.key === 'articulos') {
                      · {{ o.prefijo }} · {{ o.requiereFianza ? 'Con fianza' : 'Sin fianza' }}
                    }
                    @if (o.permiteDesfase) {
                      · Admite desfase A/B
                    }
                  </span>
                  <button
                    type="button"
                    class="icon-action"
                    title="Editar"
                    (click)="edit(s, o)"
                    [disabled]="saving()"
                    [attr.aria-label]="'Editar ' + o.nombre"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    class="icon-action danger"
                    title="Eliminar"
                    (click)="remove(s, o)"
                    [disabled]="saving()"
                    [attr.aria-label]="'Eliminar ' + o.nombre"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                    </svg>
                  </button>
                </div>
              } @empty {
                <p>No hay opciones. Añade la primera para usarla en los formularios.</p>
              }
            </div>
            <form
              class="admin-form"
              #form="ngForm"
              (ngSubmit)="save(s)"
              [id]="'catalogo-form-' + s.key"
            >
              <h3>{{ s.edit.id ? 'Editar opción' : 'Nueva opción' }}</h3>
              <div class="admin-fields">
                <label
                  >Nombre<input name="nombre" [(ngModel)]="s.edit.nombre" required maxlength="100"
                /></label>
                @if (s.key === 'articulos') {
                  <label
                    >Prefijo<input
                      name="prefijo"
                      [(ngModel)]="s.edit.prefijo"
                      required
                      pattern="[A-Za-z]{1,10}"
                      maxlength="10"
                  /></label>
                  <label class="admin-check"
                    ><input
                      type="checkbox"
                      name="requiereFianza"
                      [(ngModel)]="s.edit.requiereFianza"
                    />Requiere fianza</label
                  >
                }
                @if (s.key === 'instrumentos') {
                  <label class="admin-check"
                    ><input
                      type="checkbox"
                      name="permiteDesfase"
                      [(ngModel)]="s.edit.permiteDesfase"
                    />Admite desfase A/B</label
                  >
                }
              </div>
              <div class="admin-actions">
                <button
                  class="primary-btn"
                  [disabled]="form.invalid || !s.edit.nombre.trim() || saving()"
                >
                  {{ saving() ? 'Guardando…' : 'Guardar opción' }}
                </button>
                @if (s.edit.id) {
                  <button type="button" class="outline" (click)="reset(s)" [disabled]="saving()">
                    Cancelar edición
                  </button>
                }
              </div>
            </form>
          </section>
        }
      }
    </section>
  `,
})
export class Catalogos {
  private api = inject(AdminService);
  loading = signal(true);
  ready = signal(false);
  saving = signal(false);
  error = signal('');
  message = signal('');
  sections: Seccion[] = [
    {
      key: 'articulos',
      titulo: 'Tipos de inventario',
      descripcion: 'Artículos, prefijos de identificación y fianza.',
      items: [],
      edit: this.empty(),
    },
    {
      key: 'tipos-socio',
      titulo: 'Tipos de socios',
      descripcion: 'Clasificaciones disponibles en la ficha del socio.',
      items: [],
      edit: this.empty(),
    },
    {
      key: 'instrumentos',
      titulo: 'Instrumentos',
      descripcion: 'Instrumentos disponibles en las asignaciones por temporada.',
      items: [],
      edit: this.empty(),
    },
    {
      key: 'ubicaciones',
      titulo: 'Ubicaciones',
      descripcion: 'Lugares o personas que guardan el material.',
      items: [],
      edit: this.empty(),
    },
    {
      key: 'comercios',
      titulo: 'Comercios',
      descripcion: 'Tiendas y proveedores de los gastos y abonos de la temporada.',
      items: [],
      edit: this.empty(),
    },
  ];
  constructor() {
    this.load();
  }
  private empty(): Opcion {
    return { id: 0, nombre: '', prefijo: '', requiereFianza: false, permiteDesfase: false };
  }
  private endpoint(s: Seccion) {
    return s.key === 'articulos' ? 'articulos' : 'catalogos/' + s.key;
  }
  load() {
    this.loading.set(true);
    this.error.set('');
    forkJoin(this.sections.map((s) => this.api.list<Opcion>(this.endpoint(s)))).subscribe({
      next: (rows) => {
        rows.forEach((items, i) => (this.sections[i].items = items));
        this.ready.set(true);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(e.error?.detail || 'No se pudieron cargar los catálogos');
        this.loading.set(false);
      },
    });
  }
  edit(s: Seccion, o: Opcion) {
    s.edit = { ...o };
    this.message.set('');
    // El formulario está debajo de la lista: se lleva a la vista y se enfoca el nombre para que se vea que se está editando.
    setTimeout(() => {
      const form = document.getElementById('catalogo-form-' + s.key);
      form?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      form?.querySelector<HTMLInputElement>('input[name="nombre"]')?.focus({ preventScroll: true });
    });
  }
  reset(s: Seccion) {
    s.edit = this.empty();
  }
  save(s: Seccion) {
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    this.api.save<Opcion>(this.endpoint(s), s.edit.id || null, s.edit).subscribe({
      next: () => {
        this.saving.set(false);
        this.reset(s);
        this.message.set('Opción guardada');
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(e.error?.detail || 'No se pudo guardar la opción');
      },
    });
  }
  remove(s: Seccion, o: Opcion) {
    if (!confirm('¿Eliminar ' + o.nombre + '? Solo se puede eliminar si no está en uso.')) return;
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    this.api.remove(this.endpoint(s), o.id).subscribe({
      next: () => {
        this.saving.set(false);
        if (s.edit.id === o.id) this.reset(s);
        this.message.set('Opción eliminada');
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(e.error?.detail || 'No se pudo eliminar la opción');
      },
    });
  }
}
