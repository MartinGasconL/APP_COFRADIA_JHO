import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DataService } from '../data.service';
import { TemporadaService } from '../temporada.service';

const MESES = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
const DIAS_SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s: string) => new Date(s + 'T00:00:00');

interface Mes {
  titulo: string;
  huecos: number;
  dias: { fecha: string; dia: number; dentro: boolean }[];
}

/**
 * Alta y edición de una temporada: fechas, días de ensayo y canciones a ensayar.
 * Al editar se muestra como pestaña «Configuración» de la ficha de la temporada.
 */
@Component({
  imports: [FormsModule, RouterLink],
  template: `<section class="admin-workspace">
    @if (!id) {
      <header class="admin-heading">
        <div>
          <p class="eyebrow">Administración / Temporadas</p>
          <h1>Nueva temporada</h1>
          <p>Elige los días de ensayo y las canciones que se van a ensayar.</p>
        </div>
        <a routerLink="/administracion/temporadas">← Temporadas</a>
      </header>
    }

    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }

    <form class="admin-form" (ngSubmit)="guardar()" #f="ngForm">
      <section class="glass-panel admin-panel">
        <h2>Datos</h2>
        <div class="admin-fields">
          <label
            >Año<input type="number" name="anio" [(ngModel)]="anio" min="1900" max="2200" required
          /></label>
          <label
            >Fecha de inicio<input
              type="date"
              name="inicio"
              [ngModel]="inicio()"
              (ngModelChange)="inicio.set($event)"
              required
          /></label>
          <label
            >Fecha de fin<input
              type="date"
              name="fin"
              [ngModel]="fin()"
              (ngModelChange)="fin.set($event)"
              required
          /></label>
        </div>
      </section>

      <section class="glass-panel admin-panel" aria-labelledby="dias-titulo">
        <h2 id="dias-titulo">
          Días de ensayo <small>({{ dias().size }} elegidos)</small>
        </h2>
        @if (!meses().length) {
          <p>Indica las fechas de inicio y fin para elegir los días.</p>
        } @else {
          <div class="season-quick">
            <label
              >Marcar todos los
              <select name="semana" [(ngModel)]="diaSemana">
                @for (d of diasSemana; track $index) {
                  <option [ngValue]="$index">{{ d }}</option>
                }
              </select>
            </label>
            <button type="button" class="outline" (click)="marcarSemana(true)">Marcar</button>
            <button type="button" class="outline" (click)="marcarSemana(false)">Quitar</button>
          </div>
          <div class="season-months">
            @for (m of meses(); track m.titulo) {
              <div class="season-month">
                <h3>{{ m.titulo }}</h3>
                <div class="season-grid" role="group" [attr.aria-label]="m.titulo">
                  @for (d of ['L', 'M', 'X', 'J', 'V', 'S', 'D']; track $index) {
                    <span class="season-wd" aria-hidden="true">{{ d }}</span>
                  }
                  @for (h of hueco(m.huecos); track $index) {
                    <span></span>
                  }
                  @for (d of m.dias; track d.fecha) {
                    <button
                      type="button"
                      class="season-day"
                      [class.on]="dias().has(d.fecha)"
                      [disabled]="!d.dentro"
                      [attr.aria-pressed]="dias().has(d.fecha)"
                      [attr.aria-label]="d.fecha"
                      (click)="alternar(d.fecha)"
                    >
                      {{ d.dia }}
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        }
      </section>

      <section class="glass-panel admin-panel" aria-labelledby="canciones-titulo">
        <h2 id="canciones-titulo">
          Canciones a ensayar <small>({{ canciones().size }} elegidas)</small>
        </h2>
        <div class="season-songs">
          @for (s of repertorio(); track s.id) {
            <label class="admin-check"
              ><input
                type="checkbox"
                [checked]="canciones().has(s.id)"
                (change)="alternarCancion(s.id)"
              />{{ s.title }}{{ s.draft ? ' (borrador)' : '' }}</label
            >
          } @empty {
            <p>No hay canciones en el repertorio.</p>
          }
        </div>
      </section>

      <div class="admin-actions">
        <button class="primary-btn" [disabled]="f.invalid || saving()">
          {{ saving() ? 'Guardando…' : 'Guardar temporada' }}
        </button>
        @if (saved()) {
          <span role="status">Temporada guardada</span>
        }
      </div>
    </form>
  </section>`,
  styles: [
    `
      h2 small {
        color: var(--muted);
        font-size: 13px;
        font-weight: 500;
      }
      .season-quick {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        align-items: end;
        margin-bottom: 16px;
      }
      .season-months {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
        gap: 18px;
      }
      .season-month h3 {
        margin: 0 0 8px;
        font-size: 14px;
      }
      .season-grid {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 4px;
      }
      .season-wd {
        color: var(--muted);
        font-size: 11px;
        text-align: center;
      }
      .season-day {
        aspect-ratio: 1;
        min-height: 30px;
        padding: 0;
        border: 1px solid transparent;
        border-radius: 50%;
        background: none;
        color: var(--ink);
        font: inherit;
        font-size: 13px;
        cursor: pointer;
      }
      .season-day:hover:not(:disabled) {
        border-color: var(--tint-border);
      }
      .season-day.on {
        background: var(--color-brand);
        color: #fff;
        font-weight: 700;
      }
      .season-day:disabled {
        color: var(--border);
        cursor: default;
      }
      .season-songs {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 8px 16px;
      }
    `,
  ],
})
export class TemporadaForm {
  private api = inject(TemporadaService);
  private data = inject(DataService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly diasSemana = DIAS_SEMANA;
  id: number | null = Number(this.route.snapshot.paramMap.get('temporada')) || null;
  anio = new Date().getFullYear();
  inicio = signal('');
  fin = signal('');
  dias = signal(new Set<string>());
  canciones = signal(new Set<number>());
  diaSemana = 5;
  error = signal('');
  saving = signal(false);
  saved = signal(false);

  repertorio = computed(() =>
    // También los borradores: se puede ensayar una canción antes de publicarla.
    [...this.data.songs()].sort((a, b) => a.title.localeCompare(b.title, 'es')),
  );

  meses = computed<Mes[]>(() => {
    if (!this.inicio() || !this.fin() || this.inicio() > this.fin()) return [];
    const ini = parse(this.inicio()),
      fin = parse(this.fin());
    const out: Mes[] = [];
    for (
      let m = new Date(ini.getFullYear(), ini.getMonth(), 1);
      m <= fin && out.length < 24;
      m = new Date(m.getFullYear(), m.getMonth() + 1, 1)
    ) {
      const total = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      const dias = Array.from({ length: total }, (_, i) => {
        const f = iso(new Date(m.getFullYear(), m.getMonth(), i + 1));
        return { fecha: f, dia: i + 1, dentro: f >= this.inicio() && f <= this.fin() };
      });
      out.push({
        titulo: ((t) => t.charAt(0).toUpperCase() + t.slice(1))(MESES.format(m)),
        huecos: (m.getDay() + 6) % 7,
        dias,
      });
    }
    return out;
  });

  constructor() {
    if (this.id) {
      this.api.detalle(this.id).subscribe({
        next: (t) => {
          this.anio = t.anio;
          this.inicio.set(t.fechaInicio);
          this.fin.set(t.fechaFin);
          this.dias.set(new Set(t.dias));
          this.canciones.set(new Set(t.canciones));
        },
        error: (e) => this.error.set(e.error?.detail || 'No se pudo cargar la temporada'),
      });
    } else {
      this.inicio.set(`${this.anio}-01-01`);
      this.fin.set(`${this.anio}-12-31`);
    }
  }

  hueco = (n: number) => Array.from({ length: n });

  alternar(fecha: string) {
    const s = new Set(this.dias());
    s.has(fecha) ? s.delete(fecha) : s.add(fecha);
    this.dias.set(s);
  }

  marcarSemana(marcar: boolean) {
    const s = new Set(this.dias());
    for (const m of this.meses()) {
      for (const d of m.dias) {
        if (d.dentro && (parse(d.fecha).getDay() + 6) % 7 === this.diaSemana)
          marcar ? s.add(d.fecha) : s.delete(d.fecha);
      }
    }
    this.dias.set(s);
  }

  alternarCancion(id: number) {
    const s = new Set(this.canciones());
    s.has(id) ? s.delete(id) : s.add(id);
    this.canciones.set(s);
  }

  guardar() {
    this.saving.set(true);
    this.saved.set(false);
    this.error.set('');
    const dentro = [...this.dias()].filter((d) => d >= this.inicio() && d <= this.fin()).sort();
    this.api
      .guardar(this.id, {
        anio: this.anio,
        fechaInicio: this.inicio(),
        fechaFin: this.fin(),
        dias: dentro,
        canciones: [...this.canciones()],
      })
      .subscribe({
        next: (t) => {
          this.saving.set(false);
          this.saved.set(true);
          this.dias.set(new Set(t.dias));
          if (!this.id) this.router.navigate(['/administracion/temporadas', t.id, 'configuracion']);
        },
        error: (e) => {
          this.saving.set(false);
          this.error.set(e.error?.detail || 'No se pudo guardar la temporada');
        },
      });
  }
}
