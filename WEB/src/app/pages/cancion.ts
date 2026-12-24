import { PartColorPipe } from '../part-color.pipe';
import { Component, computed, effect, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataService, Parte, Track, TRACKS } from '../data.service';
import { etiquetasDePistas } from '../etiquetas-parte';
import { BarraPosicion, BotonVelocidad } from './controles-audio';
import { AudioEngine } from '../audio-engine';
import { InfoView } from '../info/info-view';

@Component({
  imports: [PartColorPipe, RouterLink, InfoView, BarraPosicion, BotonVelocidad],
  template: `
@if (song(); as s) {
<a class="back" routerLink="/repertorio">← Repertorio</a>
<header class="head"><div><h1>{{ s.title }}</h1><span>{{ s.description }}</span></div></header>

<section class="player card song-player" aria-label="Reproductor">
  <div class="seek">
    <button class="play" (click)="toggle()" [disabled]="!canPlay()" [attr.aria-label]="engine.playing() ? 'Pausar' : 'Reproducir'">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">@if (engine.playing()) { <path fill="currentColor" d="M6 4h4v16H6zM14 4h4v16h-4z"/> } @else { <path fill="currentColor" d="M8 5v14l11-7z"/> }</svg>
    </button>
    <button (click)="engine.stop()" [disabled]="!canPlay()" aria-label="Parar"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M6 6h12v12H6z"/></svg></button>
    <app-barra-posicion />
    <app-boton-velocidad />
  </div>

  @if (engine.loading()) { <small>Cargando audio…</small> }
  @else if (converting()) { <small>Convirtiendo audio subido, estará disponible en unos segundos…</small> }
  @else if (engine.error()) { <small>{{ engine.error() }}</small> }
</section>

<div class="tabs" role="tablist">
  <button type="button" role="tab" [class.on]="tab() === 'cancion'" [attr.aria-selected]="tab() === 'cancion'" (click)="tab.set('cancion')">Canción</button>
  <button type="button" role="tab" [class.on]="tab() === 'info'" [attr.aria-selected]="tab() === 'info'" (click)="tab.set('info')">Información</button>
</div>

@if (tab() === 'info') {
<section class="info-page card">
  <app-info-view [markdown]="s.info" emptyText="Esta canción aún no tiene información." />
</section>
} @else {
<section class="timeline card">
  <header>
    <div><h2>Cronograma</h2><span>Pulsa una parte para escucharla.</span></div>
    <button type="button" class="bpm-btn" [class.on]="engine.metronomeOn()" [attr.aria-pressed]="engine.metronomeOn()"
      (click)="engine.toggleMetronome(s.bpm)">
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="m12 3 6 17H6L12 3Zm0 3-3 9m3-9 1.5 4.5"/></svg>
      Metrónomo · {{ s.bpm }} BPM
    </button>
  </header>
  @for (part of s.partes; track part.name) {
  <button class="part"
    [class.playing]="isPlaying(part)"
    [class.selected]="selectedPart() === part"
    [style.--c]="part.color | partColor" (click)="playPart(part)">
    <i><u></u></i>
    <div>
      <small>{{ fmt(part.start) }} — {{ fmt(part.end) }}</small>
      <strong>{{ part.name }}</strong>
      <span>{{ part.note }}</span>
      <p>
        @for (tag of trackTags(part); track tag) { <em>{{ tag }}</em> }
        @if (part.question || part.answer) { <em class="pink">{{ part.question ? 'Pregunta' : 'Respuesta' }}</em> }
        @if (part.desfase) { <em class="tag-desfase">Desfase</em> }
      </p>
    </div>
  </button>
  }
</section>
}
}
  `,

})
export class Cancion implements OnInit, OnDestroy {
  private data = inject(DataService);
  private route = inject(ActivatedRoute);
  readonly engine = inject(AudioEngine);

  tab = signal<'cancion' | 'info'>('cancion');

  private id = Number(this.route.snapshot.paramMap.get('id'));
  song = computed(() => this.data.find(this.id));
  selectedPart = signal<Parte | null>(null);

  private poll?: number;

  converting = computed(() =>
    Object.values(this.song()?.tracks ?? {}).some(t => t?.status === 'PROCESSING' || t?.status === 'PENDING'));

  canPlay = computed(() => this.availableTracks().length > 0);

  playingTracks = computed<Track[]>(() => {
    const avail = this.availableTracks();
    if (avail.includes('completa')) return ['completa'];
    const main = avail.filter(t => t === 'tambor' || t === 'bombo');
    return main.length ? main : avail.slice(0, 1);
  });

  /** Pistas con audio listo, en el orden fijo del MVP. */
  availableTracks = computed(() => {
    const loaded = this.engine.loadedTracks();
    return TRACKS.filter(t => loaded.includes(t));
  });

  constructor() {
    effect(() => this.engine.setActiveTracks(this.playingTracks()));
  }

  ngOnInit() {
    const load = () => {
      const s = this.song();
      if (s) this.engine.loadSong(s, t => this.data.audioUrl(s.id, t));
    };
    if (this.song()) load();
    else this.data.refresh(this.id).subscribe(load);

    this.poll = window.setInterval(() => {
      if (!this.converting()) return;
      this.data.refresh(this.id).subscribe(() => {
        if (!this.converting()) load();
      });
    }, 3000);
  }

  ngOnDestroy() {
    clearInterval(this.poll);
    this.engine.release();
  }


  toggle() {
    this.engine.playing() ? this.engine.pause() : this.engine.play();
  }

  playPart(part: Parte) {
    this.selectedPart.set(part);
    const loaded = this.engine.loadedTracks();
    const wins = this.playingTracks().filter(t => loaded.includes(t)).map(track => {
      // Intervalo propio de la pista dentro de la parte, si lo tiene.
      const own = part.tracks.find(t => t.track === track);
      return { track, start: own ? own.start : part.start, end: own ? own.end : part.end };
    });
    if (!wins.length) return;
    this.engine.play(Math.min(...wins.map(w => w.start)), Math.max(...wins.map(w => w.end)), wins);
  }


  trackTags = etiquetasDePistas;


  isPlaying(part: Parte) {
    const position = this.engine.position();
    const started = this.engine.playing() || position > 0;
    return started && position >= part.start && position < part.end;
  }


  fmt(n: number) {
    return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
  }
}
