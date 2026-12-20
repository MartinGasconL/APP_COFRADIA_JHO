import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { Temporada, TemporadaService, fechaLarga } from '../temporada.service';
import {
  AdminService,
  Articulo,
  CatalogoOpcion,
  Kind,
  Material,
  Prestamo,
  Socio,
  paths,
} from '../admin.service';

@Component({
  imports: [FormsModule, RouterLink],
  template: ` <section class="admin-workspace">
    @if (!embebido) {
      <header class="admin-heading">
        <div>
          <p class="eyebrow">
            @if (temporada(); as t) {
              Temporada {{ t.anio }}{{ t.actual ? ' (actual)' : '' }}
            } @else {
              Administración {{ kind === 'socios' ? '' : ' / Material' }}
            }
          </p>
          <h1>{{ title }}</h1>
          <p>{{ description }}</p>
        </div>
        <div class="heading-actions">
          @if (enSociosDeTemporada()) {
            <button type="button" class="outline" (click)="abrirAsignar(asignar)">
              Añadir socio
            </button>
          }
          <a class="primary-btn" [routerLink]="path + '/nuevo'" [queryParams]="nuevoParams()">{{
            newLabel
          }}</a>
        </div>
      </header>
    } @else {
      <div class="heading-actions embedded-actions">
        @if (enSociosDeTemporada()) {
          <button type="button" class="outline" (click)="abrirAsignar(asignar)">
            Añadir socio
          </button>
        }
        <a class="primary-btn" [routerLink]="path + '/nuevo'" [queryParams]="nuevoParams()">{{
          newLabel
        }}</a>
      </div>
    }
    @if (error()) {
      <p role="alert" class="admin-error">
        {{ error() }} <button class="outline" (click)="load()">Reintentar</button>
      </p>
    }
    <div class="admin-stats">
      <div class="stat-card">
        <span>Total {{ title.toLowerCase() }}</span
        ><strong>{{ rows().length }}</strong>
      </div>
      <div class="stat-card">
        <span>{{
          kind === 'socios' ? 'Activos' : kind === 'materiales' ? 'Disponibles' : 'En curso'
        }}</span
        ><strong>{{ activeCount() }}</strong>
      </div>
      <div class="stat-card">
        <span>{{ kind === 'prestamos' ? 'Fianzas pendientes' : 'Resultados de búsqueda' }}</span
        ><strong>{{ kind === 'prestamos' ? pendingCount() : filtered().length }}</strong>
      </div>
    </div>
    <section class="glass-panel admin-panel" aria-label="Filtros y resultados">
      <div class="admin-filters">
        <label class="admin-search"
          >Buscar<input
            type="search"
            [(ngModel)]="query"
            placeholder="Buscar por nombre o identificador"
        /></label>
        @if (kind === 'materiales') {
          <label
            >Artículo<select [(ngModel)]="article">
              <option value="">Todos</option>
              @for (a of articles(); track a.id) {
                <option [value]="a.id">{{ a.nombre }}</option>
              }
            </select></label
          >
          <label
            >Grupo<select [(ngModel)]="group">
              <option value="">Todos</option>
              @for (g of ['Adulto', 'Infantil', 'Cadete']; track g) {
                <option>{{ g }}</option>
              }
            </select></label
          >
        }
        @if (kind === 'prestamos') {
          <label
            >Año<select [(ngModel)]="year">
              <option value="">Todos</option>
              @for (y of years(); track y) {
                <option [value]="y">{{ y }}</option>
              }
              <option value="sin-entregar">Sin entregar</option>
            </select></label
          >
          <label
            >Socio<select [(ngModel)]="socio">
              <option value="">Todos</option>
              @for (s of socios(); track s.numeroSocio) {
                <option [value]="s.numeroSocio">{{ s.nombre }} {{ s.apellidos }}</option>
              }
            </select></label
          >
        }
        <label
          >Estado<select [(ngModel)]="state">
            <option value="">Todos</option>
            @for (s of states; track s) {
              <option>{{ s }}</option>
            }
          </select></label
        >
      </div>
      @if (loading()) {
        <p role="status">Cargando…</p>
      } @else {
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>
                  {{ kind === 'materiales' ? 'Pieza' : 'Socio' }}
                </th>
                <th>
                  {{
                    kind === 'materiales'
                      ? 'Artículo / Grupo'
                      : kind === 'socios'
                        ? 'Tipo / Alta'
                        : 'Piezas / Entrega'
                  }}
                </th>
                <th>Estado</th>
                <th><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              @for (row of filtered(); track row.id) {
                <tr>
                  <td class="fila-titulo">
                    <a [routerLink]="path + '/' + row.id" [queryParams]="fichaParams()">
                      @if (kind === 'socios') {
                        <span class="avatar" aria-hidden="true">{{
                          row.name.slice(0, 2).toUpperCase()
                        }}</span>
                      }
                      {{ row.name }}</a
                    >
                    <span
                      class="status-pill fila-estado"
                      [attr.data-state]="row.state"
                      aria-hidden="true"
                      >{{ row.state }}</span
                    >
                    @if (row.refund) {
                      <span
                        class="status-pill fila-estado"
                        data-state="pendiente"
                        aria-hidden="true"
                        >Devolver fianza</span
                      >
                    }
                    @if (row.deposit) {
                      <span
                        class="status-pill fila-estado"
                        data-state="pendiente"
                        aria-hidden="true"
                        >Fianza pendiente</span
                      >
                    }
                    <span class="fila-sub" aria-hidden="true">{{ row.detail }}</span>
                  </td>
                  <td class="solo-escritorio">
                    {{ row.detail }}
                  </td>
                  <td class="solo-escritorio">
                    <span class="status-pill" [attr.data-state]="row.state">{{ row.state }}</span>
                    @if (row.refund) {
                      <span class="status-pill" data-state="pendiente">Devolver fianza</span>
                    }
                    @if (row.deposit) {
                      <span class="status-pill" data-state="pendiente">Fianza pendiente</span>
                    }
                  </td>
                  <td>
                    <span class="row-actions">
                      @if (confirmRow() === row.id) {
                        <button
                          type="button"
                          class="icon-action danger"
                          (click)="removeRow(row)"
                          [disabled]="saving()"
                          [title]="enSociosDeTemporada() ? 'Confirmar' : 'Confirmar borrado'"
                          [attr.aria-label]="
                            enSociosDeTemporada()
                              ? 'Confirmar quitar a ' + row.name + ' de la temporada'
                              : 'Confirmar borrado de ' + (row.label || row.name)
                          "
                        >
                          <svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7" /></svg>
                        </button>
                        <button
                          type="button"
                          class="icon-action"
                          (click)="confirmRow.set(null)"
                          title="Cancelar"
                          aria-label="Cancelar"
                        >
                          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
                        </button>
                      } @else {
                        <a
                          class="icon-action"
                          [routerLink]="path + '/' + row.id"
                          [queryParams]="fichaParams()"
                          title="Editar"
                          [attr.aria-label]="'Editar ' + (row.label || row.name)"
                          ><svg viewBox="0 0 24 24">
                            <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></svg
                        ></a>
                        <button
                          type="button"
                          class="icon-action danger"
                          (click)="confirmRow.set(row.id)"
                          [title]="enSociosDeTemporada() ? 'Quitar de la temporada' : 'Borrar'"
                          [attr.aria-label]="
                            enSociosDeTemporada()
                              ? 'Quitar a ' + row.name + ' de la temporada'
                              : 'Borrar ' + (row.label || row.name)
                          "
                        >
                          @if (enSociosDeTemporada()) {
                            <svg viewBox="0 0 24 24"><path d="M5 12h14" /></svg>
                          } @else {
                            <svg viewBox="0 0 24 24">
                              <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                            </svg>
                          }
                        </button>
                      }
                    </span>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="4">
                    No hay resultados. Puedes cambiar los filtros o crear un registro.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
    <dialog
      #asignar
      class="admin-dialog"
      aria-labelledby="asig-titulo"
      (cancel)="saving() && $event.preventDefault()"
    >
      @if (temporada(); as t) {
        <h2 id="asig-titulo">Añadir socio a la temporada {{ t.anio }}</h2>
        <form (ngSubmit)="asignarSocio(asignar)" #fa="ngForm">
          @if (sinAsignar().length) {
            <div class="admin-fields">
              <label
                >Socio<select name="asigSocio" [(ngModel)]="nueva.socio" required>
                  <option [ngValue]="0" disabled>Selecciona un socio</option>
                  @for (s of sinAsignar(); track s.numeroSocio) {
                    <option [ngValue]="s.numeroSocio">
                      {{ (s.nombre + ' ' + (s.apellidos || '')).trim() }}
                    </option>
                  }
                </select></label
              >
              <label
                >Instrumento<select
                  name="asigInstrumento"
                  [(ngModel)]="nueva.instrumento"
                  (ngModelChange)="nueva.desfase = null"
                  required
                >
                  <option value="" disabled>Selecciona un instrumento</option>
                  @for (i of instrumentos(); track i.id) {
                    <option [value]="i.nombre">{{ i.nombre }}</option>
                  }
                </select></label
              >
              <label
                >Desfase<select
                  name="asigDesfase"
                  [(ngModel)]="nueva.desfase"
                  [disabled]="!permiteDesfase(nueva.instrumento)"
                >
                  <option [ngValue]="null">Sin desfase</option>
                  <option>A</option>
                  <option>B</option>
                </select></label
              >
            </div>
          } @else {
            <p>Todos los socios activos ya están en esta temporada.</p>
          }
          @if (formError()) {
            <p role="alert" class="admin-error">{{ formError() }}</p>
          }
          <div class="admin-actions">
            <button type="button" class="outline" (click)="asignar.close()" [disabled]="saving()">
              Cancelar
            </button>
            @if (sinAsignar().length) {
              <button class="primary-btn" [disabled]="fa.invalid || !nueva.socio || saving()">
                {{ saving() ? 'Añadiendo…' : 'Añadir a la temporada' }}
              </button>
            }
          </div>
        </form>
      }
    </dialog>
  </section>`,
  styles: [
    `
      .article-meta {
        display: block;
        margin-top: 3px;
        color: var(--muted);
        font-size: 12px;
        font-weight: 400;
      }
      .heading-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        align-items: center;
      }
      .embedded-actions {
        justify-content: flex-end;
        margin-bottom: 16px;
      }
    `,
  ],
})
export class AdminList {
  private api = inject(AdminService);
  kind = inject(ActivatedRoute).snapshot.data['kind'] as Kind;
  private temporadas = inject(TemporadaService);
  /** Dentro de una temporada («actual» o su id) se muestran solo sus socios y préstamos. */
  private enTemporada = inject(ActivatedRoute).snapshot.paramMap.get('temporada');
  /** Pestaña de la ficha de una temporada: la cabecera la pone la ficha. */
  embebido = !!inject(ActivatedRoute).snapshot.data['embebido'];
  temporada = signal<Temporada | null>(null);
  path = paths[this.kind];
  title =
    this.kind === 'socios' ? 'Socios' : this.kind === 'materiales' ? 'Inventario' : 'Préstamos';
  newLabel =
    this.kind === 'socios'
      ? 'Nuevo socio'
      : this.kind === 'materiales'
        ? 'Nueva pieza'
        : 'Nuevo préstamo';
  description =
    this.kind === 'socios'
      ? 'Personas que forman parte de la cofradía.'
      : this.kind === 'materiales'
        ? 'Piezas, ubicación y disponibilidad del material.'
        : 'Entregas, devoluciones y fianzas.';
  states =
    this.kind === 'socios'
      ? ['activo', 'baja']
      : this.kind === 'materiales'
        ? ['disponible', 'prestado', 'roto', 'descatalogado']
        : ['reservado', 'en curso', 'devuelto'];
  rows = signal<
    {
      id: number;
      name: string;
      /** Para los botones: con una persona en varios préstamos, las piezas los distinguen. */
      label?: string;
      detail: string;
      state: string;
      condition?: string;
      article?: number;
      group?: string;
      deposit?: boolean;
      /** El material ha vuelto, pero la fianza sigue sin devolverse. */
      refund?: boolean;
      year?: string;
      socio?: number;
    }[]
  >([]);
  socios = signal<Socio[]>([]);
  year = '';
  socio = '';
  articles = signal<Articulo[]>([]);
  confirmRow = signal<number | null>(null);
  loading = signal(true);
  saving = signal(false);
  error = signal('');
  query = '';
  state = '';
  article = '';
  group = '';
  constructor() {
    this.load();
  }
  load() {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      rows: this.api.list<Socio | Material | Prestamo>(this.kind),
      articles: this.api.list<Articulo>('articulos'),
      socios: this.api.list<Socio>('socios'),
      materials: this.kind === 'prestamos' ? this.api.list<Material>('materiales') : of([]),
      temporada: this.enTemporada
        ? this.temporadas
            .detalle(this.enTemporada === 'actual' ? 'actual' : Number(this.enTemporada))
            .pipe(catchError(() => of(null)))
        : of(null),
    }).subscribe({
      next: (data) => {
        this.temporada.set(data.temporada);
        if (this.enTemporada && !data.temporada) {
          this.error.set('Aún no hay ninguna temporada. Créala en Temporadas.');
        }
        const t = data.temporada;
        if (t) {
          data.rows = data.rows.filter((r) =>
            this.kind === 'socios'
              ? (r as Socio).asignaciones?.some((a) => a.temporada === t.anio)
              : this.kind === 'prestamos'
                ? (r as Prestamo).temporadaId === t.id
                : true,
          );
        }
        this.articles.set(data.articles);
        this.socios.set(data.socios);
        this.rows.set(
          data.rows.map((r) => {
            if (this.kind === 'socios') {
              const s = r as Socio;
              const a = t && s.asignaciones.find((x) => x.temporada === t.anio);
              return {
                id: s.numeroSocio,
                name: `${s.nombre} ${s.apellidos || ''}`.trim(),
                detail: a
                  ? `${a.instrumento}${a.desfase ? ' ' + a.desfase : ''} · ${s.tipoSocio || 'Sin tipo'}`
                  : `${s.tipoSocio || 'Sin tipo'} · Alta ${fechaLarga(s.fechaAlta)}`,
                state: s.estado,
              };
            }
            if (this.kind === 'materiales') {
              const m = r as Material;
              return {
                id: m.id,
                name: m.identificador,
                detail: `${data.articles.find((a) => a.id === m.articuloId)?.nombre || ''} · ${m.grupoEdad} ${m.talla || ''}`,
                state: m.prestado ? 'prestado' : m.estado,
                condition: m.estado,
                article: m.articuloId,
                group: m.grupoEdad,
              };
            }
            const p = r as Prestamo;
            const s = data.socios.find((s) => s.numeroSocio === p.socioId);
            const quien = s
              ? `${s.nombre} ${s.apellidos || ''}`.trim()
              : (p.socioNombre || 'Socio') + ' (baja)';
            const piezas = p.lineas
              .map((l) => data.materials.find((m) => m.id === l.materialId)?.identificador)
              .filter(Boolean)
              .join(', ');
            return {
              id: p.id,
              name: quien,
              label: `préstamo de ${quien}${piezas ? ` (${piezas})` : ''}`,
              detail: [piezas, p.fechaPrestamo ? fechaLarga(p.fechaPrestamo) : 'Sin entregar']
                .filter(Boolean)
                .join(' · '),
              state: p.estado,
              deposit: !p.fianzaPagada && (p.fianzaImporte || 0) > 0,
              refund: p.estado === 'devuelto' && p.fianzaPagada && !p.fianzaDevuelta,
              year: p.fechaPrestamo ? p.fechaPrestamo.slice(0, 4) : 'sin-entregar',
              socio: p.socioId,
            };
          }),
        );
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(e.error?.detail || 'No se pudieron cargar los datos');
        this.loading.set(false);
      },
    });
  }
  filtered() {
    const q = this.query.toLocaleLowerCase();
    return this.rows().filter(
      (r) =>
        (r.name + ' ' + r.detail).toLocaleLowerCase().includes(q) &&
        (!this.state || r.state === this.state || r.condition === this.state) &&
        (!this.article || r.article === Number(this.article)) &&
        (!this.group || r.group === this.group) &&
        (!this.year || r.year === this.year) &&
        (!this.socio || r.socio === Number(this.socio)),
    );
  }
  /** Años con préstamos entregados, del más reciente al más antiguo. */
  years() {
    return [
      ...new Set(
        this.rows()
          .map((r) => r.year)
          .filter((y): y is string => !!y && y !== 'sin-entregar'),
      ),
    ]
      .sort()
      .reverse();
  }
  activeCount() {
    return this.rows().filter(
      (r) =>
        r.state ===
        (this.kind === 'socios'
          ? 'activo'
          : this.kind === 'materiales'
            ? 'disponible'
            : 'en curso'),
    ).length;
  }
  pendingCount() {
    return this.rows().filter((r) => r.deposit).length;
  }
  removeRow(row: { id: number; name: string; label?: string }) {
    this.saving.set(true);
    const t = this.temporada();
    // En la pestaña de una temporada, el socio sale de ella pero su ficha sigue.
    const peticion =
      this.enSociosDeTemporada() && t
        ? this.api.quitarTemporada(row.id, t.anio)
        : this.api.remove(this.kind, row.id);
    peticion.subscribe({
      next: () => {
        this.saving.set(false);
        this.confirmRow.set(null);
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.confirmRow.set(null);
        this.error.set(e.error?.detail || `No se pudo borrar ${row.label || row.name}`);
      },
    });
  }
  enSociosDeTemporada() {
    return this.kind === 'socios' && !!this.temporada();
  }
  /** Lo nuevo creado desde una temporada pertenece a ella (y su ficha vuelve aquí). */
  nuevoParams() {
    const t = this.temporada();
    if (!t || this.kind === 'materiales') return {};
    return this.kind === 'socios' ? { temporada: t.id, anio: t.anio } : { temporada: t.id };
  }
  fichaParams() {
    const t = this.temporada();
    return this.kind === 'socios' && t ? { temporada: t.id } : {};
  }
  instrumentos = signal<CatalogoOpcion[]>([]);
  formError = signal('');
  nueva = { socio: 0, instrumento: '', desfase: null as string | null };
  /** Socios activos que aún no están en la temporada, por orden alfabético. */
  sinAsignar() {
    const t = this.temporada();
    if (!t) return [];
    return this.socios()
      .filter((s) => s.estado !== 'baja' && !s.asignaciones?.some((a) => a.temporada === t.anio))
      .sort((a, b) =>
        `${a.nombre} ${a.apellidos || ''}`.localeCompare(`${b.nombre} ${b.apellidos || ''}`, 'es'),
      );
  }
  permiteDesfase(nombre: string) {
    return this.instrumentos().some((i) => i.nombre === nombre && i.permiteDesfase);
  }
  abrirAsignar(dialogo: HTMLDialogElement) {
    this.nueva = { socio: 0, instrumento: '', desfase: null };
    this.formError.set('');
    if (!this.instrumentos().length)
      this.api.list<CatalogoOpcion>('catalogos/instrumentos').subscribe({
        next: (i) => this.instrumentos.set(i),
        error: (e) =>
          this.formError.set(e.error?.detail || 'No se pudieron cargar los instrumentos'),
      });
    dialogo.showModal();
  }
  asignarSocio(dialogo: HTMLDialogElement) {
    const t = this.temporada();
    if (!t || !this.nueva.socio) return;
    this.saving.set(true);
    this.formError.set('');
    this.api
      .asignarTemporada(this.nueva.socio, t.anio, {
        instrumento: this.nueva.instrumento,
        desfase: this.nueva.desfase,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          dialogo.close();
          this.load();
        },
        error: (e) => {
          this.saving.set(false);
          this.formError.set(e.error?.detail || 'No se pudo añadir el socio a la temporada');
        },
      });
  }
}
