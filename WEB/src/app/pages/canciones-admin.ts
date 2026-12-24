import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService, Song } from '../data.service';

@Component({
  imports: [RouterLink],
  template: `
    <header class="head">
      <div>
        <h1>Canciones</h1>
        <span>{{ songs().length }} {{ songs().length === 1 ? 'canción' : 'canciones' }}</span>
      </div>
      <a routerLink="/administracion/canciones/nueva">+ Nueva canción</a>
    </header>

    <section class="admin-list card">
      <header>
        <span>Título</span><span>Uso</span><span>Estado</span><span>Audio</span><span></span>
      </header>
      @for (song of songs(); track song.id) {
        <a [routerLink]="['/administracion/canciones', song.id]">
          <div>
            <span
              ><b>{{ song.title }}</b
              ><small>{{ song.description || 'Sin descripción' }}</small></span
            >
          </div>
          <span class="usage-tags">
            @if (song.procesion) {
              <em>Procesión</em>
            }
            @if (song.exhibicion) {
              <em>Exhibición</em>
            }
          </span>
          <span class="song-status">
            <em [class.draft]="song.draft">{{ song.draft ? 'Borrador' : 'Publicada' }}</em>
          </span>
          <span class="audio-state">
            @if (!hasAudio(song)) {
              <em class="missing">Sin audio</em>
            }
          </span>
          <strong aria-hidden="true">›</strong>
        </a>
      }
    </section>
    @if (!songs().length) {
      <div class="no-parts">Aún no hay canciones publicadas.</div>
    }
  `,
})
export class CancionesAdmin {
  data = inject(DataService);
  songs = computed(() => this.data.songs().filter((s) => !s.draft));

  hasAudio(s: Song) {
    return Object.values(s.tracks).some((t) => t?.status === 'READY');
  }
}
