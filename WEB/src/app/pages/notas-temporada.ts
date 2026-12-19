import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NotaTemporada, TemporadaService } from '../temporada.service';

const fechaHora = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** Pestaña «Notas» de una temporada: lo que conviene recordar para las próximas. */
@Component({
  template: `<section class="admin-workspace">
    <form class="glass-panel admin-panel notas-nueva" (submit)="$event.preventDefault(); anadir()">
      <label
        >Nueva nota
        <textarea
          name="nueva"
          rows="3"
          maxlength="10000"
          placeholder="Algo a tener en cuenta para la próxima temporada…"
          [value]="nueva()"
          (input)="nueva.set($any($event.target).value)"
          (keydown.control.enter)="anadir()"
          (keydown.meta.enter)="anadir()"
        ></textarea>
      </label>
      <div class="admin-actions">
        <button class="primary-btn" [disabled]="!nueva().trim() || guardando()">
          {{ guardando() ? 'Añadiendo…' : 'Añadir nota' }}
        </button>
      </div>
    </form>

    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }

    <section class="glass-panel admin-panel" aria-label="Notas de la temporada">
      @if (cargando()) {
        <p role="status">Cargando…</p>
      } @else if (!notas().length) {
        <p class="notas-vacio">
          Aún no hay notas. Apunta aquí lo que convenga recordar para la próxima temporada.
        </p>
      } @else {
        <ul class="notas">
          @for (n of notas(); track n.id) {
            <li>
              @if (editando() === n.id) {
                <form (submit)="$event.preventDefault(); guardar(n)">
                  <textarea
                    aria-label="Texto de la nota"
                    rows="3"
                    maxlength="10000"
                    [value]="borrador()"
                    (input)="borrador.set($any($event.target).value)"
                    (keydown.control.enter)="guardar(n)"
                    (keydown.meta.enter)="guardar(n)"
                    (keydown.escape)="editando.set(null)"
                  ></textarea>
                  <div class="admin-actions">
                    <button type="button" class="outline" (click)="editando.set(null)">
                      Cancelar
                    </button>
                    <button class="primary-btn" [disabled]="!borrador().trim() || guardando()">
                      Guardar
                    </button>
                  </div>
                </form>
              } @else {
                <div class="nota">
                  <p class="nota-texto">{{ n.texto }}</p>
                  <p class="nota-meta">
                    {{ fecha(n.registradoEn) }}
                    @if (n.registradoPor) {
                      · {{ n.registradoPor }}
                    }
                    @if (n.editadoEn) {
                      · editada
                    }
                  </p>
                </div>
                <span class="row-actions">
                  @if (confirmar() === n.id) {
                    <button
                      type="button"
                      class="icon-action danger"
                      (click)="borrar(n)"
                      title="Confirmar borrado"
                      aria-label="Confirmar borrado de la nota"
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
                      (click)="editar(n)"
                      title="Editar"
                      aria-label="Editar la nota"
                    >
                      <svg viewBox="0 0 24 24">
                        <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      class="icon-action danger"
                      (click)="confirmar.set(n.id)"
                      title="Borrar"
                      aria-label="Borrar la nota"
                    >
                      <svg viewBox="0 0 24 24">
                        <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                      </svg>
                    </button>
                  }
                </span>
              }
            </li>
          }
        </ul>
      }
    </section>
  </section>`,
  styles: [
    `
      .notas-nueva {
        display: grid;
        gap: 12px;
      }
      .notas-nueva .admin-actions,
      .notas form .admin-actions {
        justify-content: flex-end;
        margin: 0;
      }
      textarea {
        width: 100%;
        resize: vertical;
      }
      .notas {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .notas > li {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 14px 0;
        border-bottom: 1px solid var(--border);
      }
      .notas > li:first-child {
        padding-top: 0;
      }
      .notas > li:last-child {
        padding-bottom: 0;
        border-bottom: 0;
      }
      .notas form {
        display: grid;
        flex: 1;
        gap: 10px;
      }
      .nota {
        flex: 1;
        min-width: 0;
      }
      .nota-texto {
        margin: 0;
        color: var(--ink);
        font-size: 16px;
        line-height: 1.5;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .nota-meta {
        margin: 4px 0 0;
        color: var(--muted);
        font-size: 13px;
      }
      .notas-vacio {
        margin: 0;
        color: var(--muted);
      }
    `,
  ],
})
export class NotasTemporada {
  private api = inject(TemporadaService);

  private temporadaId: number | null = null;
  notas = signal<NotaTemporada[]>([]);
  cargando = signal(true);
  guardando = signal(false);
  error = signal('');
  nueva = signal('');
  editando = signal<number | null>(null);
  borrador = signal('');
  confirmar = signal<number | null>(null);

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('temporada');
    this.api.detalle(!id || id === 'actual' ? 'actual' : Number(id)).subscribe({
      next: (t) => {
        this.temporadaId = t.id;
        this.api.notas(t.id).subscribe({
          next: (n) => {
            this.notas.set(n);
            this.cargando.set(false);
          },
          error: (e) => this.fallo(e, 'No se pudieron cargar las notas'),
        });
      },
      error: () => this.cargando.set(false), // el aviso lo da la ficha de la temporada
    });
  }

  fecha = (iso: string) => fechaHora.format(new Date(iso));

  anadir() {
    const texto = this.nueva().trim();
    if (!texto || this.guardando() || this.temporadaId == null) return;
    this.guardando.set(true);
    this.error.set('');
    this.api.crearNota(this.temporadaId, texto).subscribe({
      next: (n) => {
        this.guardando.set(false);
        this.nueva.set('');
        this.notas.update((l) => [n, ...l]);
      },
      error: (e) => this.fallo(e, 'No se pudo añadir la nota'),
    });
  }

  editar(n: NotaTemporada) {
    this.confirmar.set(null);
    this.borrador.set(n.texto);
    this.editando.set(n.id);
  }

  guardar(n: NotaTemporada) {
    const texto = this.borrador().trim();
    if (!texto || this.guardando()) return;
    this.guardando.set(true);
    this.error.set('');
    this.api.editarNota(n.id, texto).subscribe({
      next: (r) => {
        this.guardando.set(false);
        this.editando.set(null);
        this.notas.update((l) => l.map((x) => (x.id === r.id ? r : x)));
      },
      error: (e) => this.fallo(e, 'No se pudo guardar la nota'),
    });
  }

  borrar(n: NotaTemporada) {
    this.error.set('');
    this.api.borrarNota(n.id).subscribe({
      next: () => {
        this.confirmar.set(null);
        this.notas.update((l) => l.filter((x) => x.id !== n.id));
      },
      error: (e) => this.fallo(e, 'No se pudo borrar la nota'),
    });
  }

  private fallo(e: { error?: { detail?: string } }, texto: string) {
    this.guardando.set(false);
    this.cargando.set(false);
    this.error.set(e.error?.detail || texto);
  }
}
