import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DataService, Song } from '../data.service';
import { sinTildes } from '../texto';

@Component({
  imports: [FormsModule, RouterLink],
  styleUrl: './repertorio.scss',
  template: `
<header class="head">
  <div>
    <h1>Repertorio</h1>
    <span role="status">{{ filtered().length }} {{ filtered().length === 1 ? 'canción' : 'canciones' }}</span>
  </div>
</header>

<section class="filters glass-panel" aria-label="Filtrar repertorio">
  <div class="filter-search">
    <input type="search" aria-label="Buscar canción" placeholder="Buscar canción…" [ngModel]="search()" (ngModelChange)="search.set($event)">
    <button type="button" class="filter-button" aria-controls="repertorio-filtros" [attr.aria-expanded]="filtersOpen()" [attr.aria-label]="filterLabel()" (click)="filtersOpen.set(!filtersOpen())">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16l-6 7.5V19l-4-2v-4.5L4 5Z" /></svg>
      @if (activeFilters()) { <span class="filter-count" aria-hidden="true">{{ activeFilters() }}</span> }
    </button>
  </div>
  @if (filtersOpen()) {
    <div class="filter-fields" id="repertorio-filtros">
      <label>Uso
      <select [ngModel]="use()" (ngModelChange)="use.set($event)">
        <option value="todos">Todos los usos</option>
        <option value="procesion">Procesión</option>
        <option value="exhibicion">Exhibición</option>
      </select></label>
      <label>Pregunta / respuesta
      <select [ngModel]="qa()" (ngModelChange)="qa.set($event)">
        <option value="todos">Todas</option>
        <option value="si">Con respuesta</option>
        <option value="no">Sin respuesta</option>
      </select></label>
      <label>Desfase de bombos
      <select [ngModel]="desfase()" (ngModelChange)="desfase.set($event)">
        <option value="todos">Todos</option>
        <option value="si">Con desfase</option>
        <option value="no">Sin desfase</option>
      </select></label>
      @if (hasFilters()) { <button type="button" class="reset-filters" (click)="resetFilters()">Limpiar filtros</button> }
    </div>
  }
</section>

<section class="songs">
  @for (s of filtered(); track s.id) {
  <a class="card" [routerLink]="['/repertorio', s.id]">
    <i class="song-cover" aria-hidden="true"><span class="song-number">{{ ($index + 1).toString().padStart(2, '0') }}</span><svg viewBox="0 0 240 80"><path d="M8 35v10m12-18v26m12-37v48m12-40v32m12-24v16m12-32v48m12-60v72m12-50v28m12-34v40m12-29v18m12-36v54m12-64v74m12-58v42m12-31v20m12-41v62m12-48v34m12-24v14m12-32v50m12-38v26"/></svg><span class="cover-caption">COFRADÍA / REPERTORIO</span></i>
    <div class="song-copy">
      <h2>{{ s.title }}</h2>
      <span>{{ s.description }}</span>
      <p>
        @if (s.procesion) { <b>Procesión</b> }
        @if (s.exhibicion) { <b>Exhibición</b> }
        @if (hasDesfase(s)) { <b class="tag-desfase">Desfase de bombos</b> }
        @if (s.qa) { <b class="pink">Pregunta / respuesta</b> }
      </p>
    </div>
    <aside><strong>{{ format(s.duration) }}</strong><small>{{ s.bpm }} BPM</small></aside>
    <span class="song-arrow" aria-hidden="true">↗</span>
  </a>
  } @empty {
  <div class="card empty">
    <h2>No hay canciones con estos filtros</h2>
    <p>Prueba con otro título o quita los filtros.</p>
    <button type="button" class="reset-filters" (click)="resetFilters()">Ver todo el repertorio</button>
  </div>
  }
</section>
  `,

})
export class Repertorio {
  private data = inject(DataService);
  search = signal('');
  use = signal('todos');
  qa = signal('todos');
  desfase = signal('todos');
  filtersOpen = signal(false);
  activeFilters = computed(() => [this.use(), this.qa(), this.desfase()].filter(v => v !== 'todos').length);
  hasFilters = computed(() => !!this.search().trim() || this.activeFilters() > 0);

  filterLabel() {
    const n = this.activeFilters();
    if (!n) return 'Filtros';
    return n === 1 ? 'Filtros (1 activo)' : `Filtros (${n} activos)`;
  }

  resetFilters() {
    this.search.set('');
    this.use.set('todos');
    this.qa.set('todos');
    this.desfase.set('todos');
  }

  filtered = computed(() => {
    const words = sinTildes(this.search()).split(/\s+/).filter(Boolean);
    const use = this.use();
    const qa = this.qa();
    const desfase = this.desfase();
    return this.data.songs().filter(s => {
      if (s.draft) return false;
      const title = sinTildes(s.title);
      const text = words.every(w => title.includes(w));
      const u = use === 'todos' || (use === 'procesion' && s.procesion) || (use === 'exhibicion' && s.exhibicion);
      const q = qa === 'todos' || (qa === 'si') === s.qa;
      const d = desfase === 'todos' || (desfase === 'si') === this.hasDesfase(s);
      return text && u && q && d;
    });
  });

  hasDesfase(s: Song) {
    const parts = [...s.partes, ...(s.ramas ?? []).flatMap(r => r.partes)];
    return parts.some(p => p.desfase);
  }

  format(n: number) {
    return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  }
}

