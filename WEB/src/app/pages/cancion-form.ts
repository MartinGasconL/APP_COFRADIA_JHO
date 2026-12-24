import { PartColorPipe } from '../part-color.pipe';
import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { A11yModule } from '@angular/cdk/a11y';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, map, of, throwError } from 'rxjs';
import { DataService, Parte, ParteTrack, Song, TrackInfo, TRACKS, Track, TRACK_LABEL, TRACK_SHORT, TRACK_STATUS_LABEL, TrackStatus } from '../data.service';
import { RecorderDialog } from './recorder-dialog';
import { PartRangeBar, TimeRange, formatTime, roundToHundredths } from './part-range-bar';
import { AudioEngine, TrackWindow } from '../audio-engine';
import { InfoView } from '../info/info-view';
import { InfoEditorDialog } from '../info/info-editor-dialog';
import { etiquetasDePistas } from '../etiquetas-parte';
import { BorrarCancion } from './borrar-cancion';

const COLORS = ['#910000', '#6d28d9', '#0e7490', '#c2410c', '#15803d', '#a16207'];
const LABEL = TRACK_LABEL;

@Component({
  imports: [PartColorPipe, CommonModule, FormsModule, RouterLink, RecorderDialog, PartRangeBar, InfoView, InfoEditorDialog, A11yModule, BorrarCancion],
  template: `
@if (!ready()) {
  <a class="back" routerLink="/administracion/canciones">← Canciones</a>
  <div class="no-parts">Cargando canción…</div>
} @else {
<a class="back" routerLink="/administracion/canciones">← Canciones</a>
<header class="head">
  <div>
    <h1>{{ song.title.trim() || 'Nueva canción' }}</h1>
    @if (saveError()) {
      <span class="save-state save-error" role="alert">{{ saveError() }}</span>
    } @else {
      <span class="save-state" role="status">{{ saveStateText() }}</span>
    }
  </div>
</header>

<div class="form-main">
  <section class="card section">
    <h2>Información general</h2>
    <div class="fields two">
      <label>Título<input [(ngModel)]="song.title" required (change)="autosave()"></label>
      <label>Tempo (BPM)<input [(ngModel)]="song.bpm" type="number" (change)="autosave()"></label>
    </div>
    <label>Descripción<textarea [(ngModel)]="song.description" (change)="autosave()"></textarea></label>
    @if (audioDuration(); as seconds) {
      <p class="field-static">Duración: <b>{{ fmt(seconds) }}</b> (según el audio)</p>
    } @else {
      <label>Duración (segundos)<input [(ngModel)]="song.duration" type="number" min="1" (change)="autosave()"></label>
    }
    <div class="checks">
      <label><input [(ngModel)]="song.procesion" type="checkbox" (change)="autosave()"> Procesión</label>
      <label><input [(ngModel)]="song.exhibicion" type="checkbox" (change)="autosave()"> Exhibición</label>
    </div>
  </section>

  <section class="card section info-card">
    <div class="info-head">
      <h2>Consejos e indicaciones</h2>
      <button type="button" class="info-edit" (click)="infoOpen.set(true)" aria-label="Abrir editor de información">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4"/></svg>
        Abrir editor
      </button>
    </div>
    <p class="section-help">Es lo que verán los socios en la pestaña Información de esta canción.</p>
    <div class="info-peek"><app-info-view [markdown]="song.info" emptyText="Aún no hay información. Pulsa «Abrir editor» para escribirla." /></div>
  </section>
  @if (infoOpen()) {
    <app-info-editor-dialog [markdown]="song.info" [title]="song.title || 'Nueva canción'" [ensureSong]="ensureSaved" [saveFn]="saveInfo" (closed)="infoOpen.set(false)" />
  }

  <section class="card section">
    <h2>Pistas</h2>
    <p class="section-help">Sube un archivo de audio o graba cada instrumento. Se guardan al momento.</p>
    <ul class="track-list">
      @for (track of tracks; track track) {
      @let info = trackStates()[track];
      <li>
        <span class="track-name">{{ labels[track] }}</span>
        @if (uploadingTrack() === track) {
          <small class="track-state" data-s="UPLOADING">Subiendo…</small>
        } @else if (info) {
          <small class="track-state" [attr.data-s]="info.status" [title]="info.filename">
            {{ statusLabel(info.status) }}@if (info.status === 'READY' && info.duration) { · {{ fmt(info.duration) }} }
          </small>
        } @else {
          <small class="track-state" data-s="EMPTY">Sin audio</small>
        }
        <div class="track-actions">
          <label class="file-btn" [class.secondary]="!!info" [class.disabled]="uploadingTrack() === track">
            <input type="file" accept="audio/*,video/mp4,.mp4,.m4a" [attr.aria-label]="'Subir audio de ' + labels[track]" [disabled]="uploadingTrack() === track" (change)="setTrack(track, $event)">
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 16V4m0 0 4 4m-4-4-4 4M5 20h14"/></svg>
            Subir
          </label>
          <button type="button" class="rec-btn" [attr.aria-label]="'Grabar ' + labels[track]" (click)="recordingFor.set(track)">
            <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3Z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 11a6 6 0 0 0 12 0M12 17v4"/></svg>
            Grabar
          </button>
        </div>
      </li>
      }
    </ul>
  </section>

  <section class="card section">
    <div class="section-title">
      <div><h2>Partes</h2><p class="section-help">Define los fragmentos y qué instrumentos intervienen.</p></div>
      <button class="outline" (click)="openPart()">+ Añadir parte</button>
    </div>
    @if (!song.partes.length) { <div class="no-parts">Aún no has añadido partes.</div> }
    @else {
    <div class="parts-list">
      @for (part of song.partes; track $index; let index = $index) {
      <button (click)="openPart(index)" [attr.aria-label]="'Editar ' + part.name">
        <i [style.background]="part.color | partColor"></i>
        <span>
          <b>{{ part.name }}</b>
          <small>{{ fmt(part.start) }} — {{ fmt(part.end) }}@if (part.note) { · {{ part.note }} }</small>
          <span class="part-tags">
            @for (tag of trackTags(part); track tag) { <em>{{ tag }}</em> }
            @if (part.question || part.answer) { <em class="pink">{{ part.question ? 'Pregunta' : 'Respuesta' }}</em> }
            @if (part.desfase) { <em class="tag-desfase">Desfase</em> }
          </span>
        </span>
        <strong aria-hidden="true">›</strong>
      </button>
      }
    </div>
    }
  </section>

  <section class="card section">
    <h2>Tiempos por pista</h2>

    <div class="clone-row">
      <span>Copiar los tiempos de</span>
      <select aria-label="Pista de origen" [ngModel]="cloneFrom()" (ngModelChange)="cloneFrom.set($event)">
        @for (t of tracks; track t) { <option [ngValue]="t">{{ shortLabel(t) }}</option> }
      </select>
      <span>a</span>
      <select aria-label="Pista de destino" [ngModel]="cloneTo()" (ngModelChange)="cloneTo.set($event)">
        @for (t of tracks; track t) { <option [ngValue]="t">{{ shortLabel(t) }}</option> }
      </select>
      <span>en todas las partes</span>
      <button type="button" class="outline" (click)="cloneIntervals()" [disabled]="cloneFrom() === cloneTo()">Copiar</button>
      @if (cloneMsg()) { <small role="status">{{ cloneMsg() }}</small> }
    </div>

    <div class="track-tabs">
      @for (track of tracks; track track) {
      <button [class.active]="selectedTrack() === track" (click)="selectedTrack.set(track)">{{ shortLabel(track) }}</button>
      }
    </div>
    <div class="track-map">
      <div class="map-label">{{ labels[selectedTrack()] }}</div>
      <div class="map-bar">
        @for (part of song.partes; track $index) {
        @let r = partTrackRange(part, selectedTrack());
        <button
          [class.available]="!!r"
          [style.left.%]="(r ? r.start : part.start) / song.duration * 100"
          [style.width.%]="((r ? r.end : part.end) - (r ? r.start : part.start)) / song.duration * 100"
          [style.--part-color]="part.color | partColor" [title]="part.name + ' · ' + fmt(r ? r.start : part.start) + ' — ' + fmt(r ? r.end : part.end)" [attr.aria-label]="'Editar ' + part.name" (click)="openPart($index)">
          <span class="map-name">{{ part.name }}</span><span class="map-number">{{ $index + 1 }}</span>
        </button>
        }
      </div>
      <div class="map-bounds"><span>00:00</span><span>{{ fmt(song.duration) }}</span></div>
    </div>
  </section>

  @if (song.id) {
    <app-borrar-cancion [songId]="song.id" [draft]="song.draft" volverA="/administracion/canciones" />
  }
</div>

@if (showPopup()) {
<div class="modal-backdrop" (click)="closePart()">
  <form class="part-modal" role="dialog" aria-modal="true" aria-labelledby="part-dialog-title" cdkTrapFocus [cdkTrapFocusAutoCapture]="true" (keydown.escape)="closePart()" (click)="$event.stopPropagation()" (ngSubmit)="savePart()">
    <header>
      <div><p>PARTE</p><h2 id="part-dialog-title">{{ editingPartIndex() === null ? 'Añadir parte' : 'Editar parte' }}</h2></div>
      <button type="button" aria-label="Cerrar edición de parte" (click)="closePart()">×</button>
    </header>
    <label>Título<input [(ngModel)]="partDraft.name" name="title" required></label>
    <label>Descripción / nota<textarea [(ngModel)]="partDraft.note" name="note"></textarea></label>

    <div class="part-tracks">
      <div class="part-tracks-head">
        <span class="range-label">Fragmentos de la parte</span>
        @if (partDraft.tracks.length) {
          <small>Parte: {{ fmt(spanStart()) }} — {{ fmt(spanEnd()) }}</small>
        }
      </div>
      <p class="section-help">Una pestaña por pista. Define en cada una el intervalo en el que esa pista toca durante la parte.</p>

      <div class="track-tabs part-track-tabs">
        @for (track of tracks; track track) {
        <button type="button" [class.active]="activeTab() === track" [class.assigned]="isAssigned(track)" (click)="activeTab.set(track)">
          <span>{{ shortLabel(track) }}</span>
          @if (isAssigned(track)) { <span class="tab-dot" title="Con intervalo definido"></span> }
        </button>
        }
      </div>

      <div class="track-tab-body">
        <label class="assign-toggle">
          <input type="checkbox" [checked]="isAssigned(activeTab())" (change)="toggleTrack(activeTab())">
          {{ labels[activeTab()] }} — toca en esta parte
        </label>
        @if (rangeOf(activeTab()); as r) {
          <fieldset>
            <legend>Quién lo toca</legend>
            <label><input type="checkbox" [name]="'jefeTambores-' + activeTab()" [(ngModel)]="r.jefeTambores"> Jefe de tambores</label>
            <label><input type="checkbox" [name]="'jefeBombos-' + activeTab()" [(ngModel)]="r.jefeBombos"> Jefe de bombos</label>
          </fieldset>
          <app-part-range-bar
            [duration]="song.duration"
            [start]="r.start" [end]="r.end"
            [occupied]="trackOccupied(activeTab())"
            [position]="engine.position()"
            (startChange)="setTrackRange(activeTab(), $event, r.end)"
            (endChange)="setTrackRange(activeTab(), r.start, $event)"
            (seek)="seekTo(activeTab(), $event)"></app-part-range-bar>
          <div class="range-controls">
            <div class="range-transport">
              <button type="button" class="play" (click)="previewTrack(activeTab())" [disabled]="!trackHasAudio(activeTab())" [title]="playTrackLabel()" [attr.aria-label]="playTrackLabel()"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg></button>
              <button type="button" (click)="pause()" [disabled]="!trackHasAudio(activeTab())" title="Pausar" aria-label="Pausar"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg></button>
              <button type="button" (click)="stop()" [disabled]="!trackHasAudio(activeTab())" title="Parar" aria-label="Parar"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6 6h12v12H6z"/></svg></button>
            </div>
            <span class="range-cursor">Reproducción <b>{{ fmt(engine.position()) }}</b> / {{ fmt(song.duration) }}</span>
          </div>
          <div class="range-limits">
            <div class="range-limit">
              <label class="range-num">Inicio <input [value]="r.start" (change)="setTrackRange(activeTab(), +$any($event.target).value, r.end)" type="number" min="0" step="any" inputmode="decimal" [max]="song.duration"></label>
              <button type="button" class="range-here" (click)="setTrackRange(activeTab(), engine.position(), r.end)" [disabled]="engine.position() >= r.end">Poner el inicio aquí</button>
            </div>
            <div class="range-limit">
              <label class="range-num">Final <input [value]="r.end" (change)="setTrackRange(activeTab(), r.start, +$any($event.target).value)" type="number" min="0" step="any" inputmode="decimal" [max]="song.duration"></label>
              <button type="button" class="range-here" (click)="setTrackRange(activeTab(), r.start, engine.position())" [disabled]="engine.position() <= r.start">Poner el final aquí</button>
            </div>
          </div>
          @if (!trackHasAudio(activeTab())) { <small class="range-hint">Sin audio para {{ labels[activeTab()] | lowercase }}.</small> }
          <div class="copy-from">
            Copiar intervalo de:
            @for (t of tracks; track t) {
              @if (t !== activeTab() && isAssigned(t)) {
                <button type="button" (click)="copyIntervalFrom(t)">{{ shortLabel(t) }}</button>
              }
            }
          </div>
        } @else {
          <p class="range-hint">Activa esta pista para definir su intervalo.</p>
        }
      </div>

      <div class="part-preview">
        <button type="button" class="play" (click)="previewPart()" [disabled]="!hasAudio() || !partDraft.tracks.length" title="Reproducir la parte completa">
          <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg> Escuchar la parte completa
        </button>
        <button type="button" (click)="pause()" [disabled]="!hasAudio()" title="Pausar"><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg></button>
        <button type="button" (click)="stop()" [disabled]="!hasAudio()" title="Parar"><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M6 6h12v12H6z"/></svg></button>
        @if (!hasAudio()) { <small class="range-hint">Sube audio de la canción para escuchar.</small> }
      </div>
    </div>
    <fieldset>
      <legend>Indicativos</legend>
      <label><input [(ngModel)]="partDraft.question" name="question" type="checkbox"> Pregunta</label>
      <label><input [(ngModel)]="partDraft.answer" name="answer" type="checkbox"> Respuesta</label>
      <label><input [(ngModel)]="partDraft.desfase" name="desfase" type="checkbox"> Desfase de bombos</label>
    </fieldset>
    @if (overlapError()) { <div class="range-error">{{ overlapError() }}</div> }
    <footer>
      <button type="button" class="outline" (click)="closePart()">Cancelar</button>
      <button [disabled]="savingPart()">{{ savingPart() ? 'Guardando…' : 'Guardar parte' }}</button>
    </footer>
  </form>
</div>
}

@if (recordingFor(); as track) {
<app-recorder-dialog
  (accepted)="onRecorded(track, $event)"
  (dismissed)="recordingFor.set(null)"></app-recorder-dialog>
}
}
  `,

})
export class CancionForm implements OnInit, OnDestroy {
  data = inject(DataService);
  route = inject(ActivatedRoute);
  readonly engine = inject(AudioEngine);

  tracks = TRACKS;
  labels = LABEL;
  editing = false;
  song!: Song;

  trackStates = signal<Partial<Record<Track, TrackInfo>>>({});
  uploadingTrack = signal<Track | null>(null);
  selectedTrack = signal<Track>('tambor');
  showPopup = signal(false);
  editingPartIndex = signal<number | null>(null);
  partDraft!: Parte;
  recordingFor = signal<Track | null>(null);
  overlapError = signal<string | null>(null);
  resumeFrom = signal<number | null>(null);
  private lastPlayback: Playback | null = null;
  savingPart = signal(false);
  saveState = signal<'idle' | 'saving' | 'saved'>('idle');
  saveError = signal<string | null>(null);
  private saveAgain = false;
  private location = inject(Location);
  trackTags = etiquetasDePistas;

  audioDuration = computed(() => {
    const seconds = Object.values(this.trackStates()).map(t => (t?.status === 'READY' ? t.duration ?? 0 : 0));
    return Math.max(0, ...seconds) || null;
  });
  activeTab = signal<Track>('tambor');
  ready = signal(false);
  cloneFrom = signal<Track>('tambor');
  cloneTo = signal<Track>('bombo');
  cloneMsg = signal<string | null>(null);

  private poll?: number;

  constructor() {
    effect(() => {
      const seconds = this.audioDuration();
      if (seconds && this.ready()) this.song.duration = seconds;
    });
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const existing = id ? this.data.find(id) : undefined;
    this.editing = !!id;
    this.song = existing
      ? structuredClone(existing)
      : { id: 0, title: '', description: '', procesion: false, exhibicion: false, qa: false, bpm: 90, duration: 180, draft: false, info: '', tracks: {}, partes: [], ramas: [] };
    if (existing) this.trackStates.set(structuredClone(existing).tracks);
    if (id && !existing) {
      this.data.refresh(id).subscribe(song => {
        this.song = structuredClone(song);
        this.trackStates.set(song.tracks);
        this.ready.set(true);
        this.loadAudio();
      });
    } else {
      this.ready.set(true);
    }
  }

  ngOnInit() {
    this.loadAudio();
    this.poll = window.setInterval(() => this.refreshStatesIfNeeded(), 3000);
  }

  ngOnDestroy() {
    clearInterval(this.poll);
    this.engine.release();
  }

  private loadAudio() {
    this.engine.release();
    if (this.song.id) {
      const snapshot = { ...this.song, tracks: this.trackStates() };
      this.engine.loadSong(snapshot, t => this.data.audioUrl(this.song.id, t));
    }
  }

  private refreshStatesIfNeeded() {
    if (!this.song.id) return;
    const processing = Object.values(this.trackStates()).some(t => t?.status === 'PROCESSING');
    if (!processing) return;
    this.data.refresh(this.song.id).subscribe(fresh => {
      this.trackStates.set(fresh.tracks);
      if (!Object.values(fresh.tracks).some(t => t?.status === 'PROCESSING')) this.loadAudio();
    });
  }

  shortLabel(t: Track) { return TRACK_SHORT[t]; }
  statusLabel(s: TrackStatus) { return TRACK_STATUS_LABEL[s] ?? s; }
  hasAudio() { return this.engine.loadedTracks().length > 0; }

  // --- Subida inmediata ---

  setTrack(track: Track, e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) this.upload(track, file, file.name);
  }

  onRecorded(track: Track, payload: { blob: Blob; ext: string }) {
    this.recordingFor.set(null);
    this.upload(track, payload.blob, `grabacion-${track}.${payload.ext}`);
  }

  /** Id de la canción; si es nueva la crea antes (para poder subir archivos incrustados a la información). */
  infoOpen = signal(false);

  /** Aplica el texto del editor a la canción; si ya existe, la guarda. Si es nueva, se guardará con ella. */
  saveInfo = (info: string): Observable<unknown> => {
    this.song.info = info;
    return this.song.id ? this.data.update(this.song) : of(null);
  };

  ensureSaved = (): Observable<number> => {
    if (this.song.id) return of(this.song.id);
    if (!this.song.title.trim()) return throwError(() => new Error('Ponle un título a la canción antes de guardar.'));
    return this.data.create(this.song).pipe(map(saved => {
      this.song.id = saved.id;
      this.editing = true;
      this.location.replaceState(`/administracion/canciones/${saved.id}`);
      return saved.id;
    }));
  };

  private upload(track: Track, blob: Blob, filename: string) {
    this.saveError.set(null);
    const doUpload = () => {
      this.uploadingTrack.set(track);
      this.engine.addLocalTrack(track, blob);
      this.data.uploadTrack(this.song.id, track, blob, filename).subscribe({
        next: t => {
          this.uploadingTrack.set(null);
          this.trackStates.update(s => ({ ...s, [track]: { type: track, filename: t.originalFilename, status: t.status, duration: t.durationSeconds, version: t.version } }));
        },
        error: err => {
          this.uploadingTrack.set(null);
          this.saveError.set(`No se pudo subir ${LABEL[track].toLowerCase()}: ` + this.msg(err));
        },
      });
    };

    if (this.song.id) {
      doUpload();
      return;
    }
    // Canción nueva: hay que crearla antes de poder subir audio.
    if (!this.song.title.trim()) {
      this.saveError.set('Ponle un título a la canción antes de subir audio.');
      return;
    }
    this.uploadingTrack.set(track);
    this.ensureSaved().subscribe({
      next: () => doUpload(),
      error: err => {
        this.uploadingTrack.set(null);
        this.saveError.set('No se pudo crear la canción: ' + this.msg(err));
      },
    });
  }

  fmt = formatTime;

  // --- Clonar intervalos entre pistas (todas las partes) ---

  cloneIntervals() {
    const from = this.cloneFrom();
    const to = this.cloneTo();
    if (from === to) return;
    let n = 0;
    for (const part of this.song.partes) {
      const src = part.tracks.find(t => t.track === from);
      if (!src) continue;
      const dst = part.tracks.find(t => t.track === to);
      if (dst) { dst.start = src.start; dst.end = src.end; }
      else part.tracks.push({ track: to, start: src.start, end: src.end });
      n++;
    }
    this.recomputeSpans();
    this.cloneMsg.set(n
      ? `Copiado en ${n} ${n === 1 ? 'parte' : 'partes'}.`
      : `Ninguna parte tiene tiempos de ${TRACK_SHORT[from]} para copiar.`);
    if (n) this.autosave();
  }

  copyIntervalFrom(source: Track) {
    const src = this.rangeOf(source);
    const dst = this.rangeOf(this.activeTab());
    if (!src || !dst) return;
    dst.start = src.start;
    dst.end = src.end;
  }

  private recomputeSpans() {
    for (const part of this.song.partes) {
      if (part.tracks.length) {
        part.start = Math.min(...part.tracks.map(t => t.start));
        part.end = Math.max(...part.tracks.map(t => t.end));
      }
    }
  }

  // --- Editor de partes ---

  spanStart() {
    return this.partDraft.tracks.length ? Math.min(...this.partDraft.tracks.map(t => t.start)) : 0;
  }
  spanEnd() {
    return this.partDraft.tracks.length ? Math.max(...this.partDraft.tracks.map(t => t.end)) : 0;
  }

  openPart(index: number | null = null) {
    this.stop();
    this.editingPartIndex.set(index);
    this.overlapError.set(null);
    this.activeTab.set('tambor');
    if (index === null) {
      this.partDraft = {
        name: '', note: '', start: 0, end: 0,
        color: COLORS[this.song.partes.length % COLORS.length], tracks: [],
      };
    } else {
      this.partDraft = structuredClone(this.song.partes[index]);
    }
    this.showPopup.set(true);
  }

  closePart() {
    this.stop();
    this.showPopup.set(false);
  }

  isAssigned(track: Track) {
    return this.partDraft.tracks.some(t => t.track === track);
  }

  rangeOf(track: Track): ParteTrack | undefined {
    return this.partDraft.tracks.find(t => t.track === track);
  }

  trackHasAudio(track: Track) {
    return this.engine.loadedTracks().includes(track);
  }

  partTrackRange(part: Parte, track: Track): ParteTrack | null {
    return part.tracks.find(t => t.track === track) ?? null;
  }

  /** Intervalos de las demás partes para esta misma pista (grises, no se pueden pisar). */
  trackOccupied(track: Track): TimeRange[] {
    const editing = this.editingPartIndex();
    return this.song.partes
      .filter((_, i) => i !== editing)
      .flatMap(p => p.tracks.filter(t => t.track === track).map(t => ({ start: t.start, end: t.end })));
  }

  toggleTrack(track: Track) {
    if (this.isAssigned(track)) {
      this.partDraft.tracks = this.partDraft.tracks.filter(t => t.track !== track);
    } else {
      const slot = this.freeSlotForTrack(track);
      const w = Math.max(5, Math.min(30, Math.round((slot.end - slot.start) * 0.5)));
      this.partDraft.tracks = [...this.partDraft.tracks,
        { track, start: slot.start, end: Math.min(slot.start + w, slot.end) }];
    }
  }

  setTrackRange(track: Track, start: number, end: number) {
    const t = this.rangeOf(track);
    if (!t) return;
    t.start = Math.max(0, roundToHundredths(start));
    t.end = Math.min(this.song.duration, roundToHundredths(end));
  }

  /** El hueco libre MÁS GRANDE para esta pista (así una parte nueva no queda encajonada). */
  private freeSlotForTrack(track: Track): TimeRange {
    const occ = this.trackOccupied(track).slice().sort((a, b) => a.start - b.start);
    const gaps: TimeRange[] = [];
    let cursor = 0;
    for (const r of occ) {
      if (r.start - cursor >= 1) gaps.push({ start: cursor, end: r.start });
      cursor = Math.max(cursor, r.end);
    }
    if (this.song.duration - cursor >= 1) gaps.push({ start: cursor, end: this.song.duration });
    gaps.sort((a, b) => (b.end - b.start) - (a.end - a.start));
    return gaps[0] ?? { start: 0, end: this.song.duration };
  }

  previewPart() {
    const windows: TrackWindow[] = this.partDraft.tracks
      .filter(t => this.engine.loadedTracks().includes(t.track))
      .map(t => ({ track: t.track, start: t.start, end: t.end }));
    if (!this.hasAudio() || !windows.length) return;
    if (this.resume('part')) return;
    this.play({ kind: 'part', to: this.spanEnd(), windows }, this.spanStart());
  }

  previewTrack(track: Track) {
    const r = this.rangeOf(track);
    if (!r || !this.trackHasAudio(track)) return;
    if (this.resume('track', track)) return;
    this.play({ kind: 'track', track, to: r.end, windows: [{ track, start: r.start, end: r.end }] }, r.start);
  }

  playTrackLabel() {
    return this.resumeFrom() === null ? 'Reproducir solo esta pista' : 'Continuar esta pista desde el cursor';
  }

  seekTo(track: Track, seconds: number) {
    const wholeTrack: Playback = { kind: 'track', track, windows: [{ track, start: 0, end: this.song.duration }] };
    if (this.engine.playing() && this.trackHasAudio(track)) {
      this.play(wholeTrack, seconds);
      return;
    }
    this.engine.seek(seconds);
    this.lastPlayback = wholeTrack;
    this.resumeFrom.set(seconds);
  }

  pause() {
    if (!this.engine.playing()) return;
    this.engine.pause();
    this.resumeFrom.set(this.engine.position());
  }

  stop() {
    this.engine.stop();
    this.resumeFrom.set(null);
    this.lastPlayback = null;
  }

  private play(playback: Playback, from: number) {
    this.lastPlayback = playback;
    this.resumeFrom.set(null);
    this.engine.play(from, playback.to, playback.windows);
  }

  private resume(kind: Playback['kind'], track?: Track) {
    const from = this.resumeFrom();
    const last = this.lastPlayback;
    if (from === null || last?.kind !== kind || last.track !== track) return false;
    if (last.to !== undefined && from >= last.to) return false;
    this.play(last, from);
    return true;
  }

  savePart() {
    if (this.savingPart()) return;
    const d = this.partDraft;
    if (!d.tracks.length) {
      this.overlapError.set('Añade al menos una pista a la parte.');
      return;
    }
    for (const t of d.tracks) {
      t.start = Math.max(0, roundToHundredths(t.start));
      t.end = Math.min(this.song.duration, roundToHundredths(t.end));
      if (t.end <= t.start) {
        this.overlapError.set(`El intervalo de ${LABEL[t.track].toLowerCase()} no es válido.`);
        return;
      }
      if (this.trackOccupied(t.track).some(r => t.start < r.end && t.end > r.start)) {
        this.overlapError.set(`${LABEL[t.track]} se solapa con otra parte.`);
        return;
      }
    }
    d.start = this.spanStart();
    d.end = this.spanEnd();
    this.overlapError.set(null);

    const previousParts = this.song.partes;
    const parts = [...previousParts];
    const i = this.editingPartIndex();
    if (i === null) parts.push(d);
    else parts[i] = d;
    this.song.partes = parts.sort((a, b) => a.start - b.start);

    this.savingPart.set(true);
    const request: Observable<unknown> = this.song.id ? this.data.update(this.song) : this.ensureSaved();
    request.subscribe({
      next: () => {
        this.savingPart.set(false);
        this.saveState.set('saved');
        this.closePart();
      },
      error: err => {
        this.song.partes = previousParts;
        this.savingPart.set(false);
        this.overlapError.set('No se pudo guardar la parte: ' + this.msg(err));
      },
    });
  }

  saveStateText() {
    if (this.saveState() === 'saving') return 'Guardando…';
    if (this.saveState() === 'saved') return 'Guardado';
    return this.song.id ? 'Los cambios se guardan solos' : 'Ponle un título para guardarla';
  }

  autosave() {
    this.saveError.set(null);
    if (!this.song.title.trim()) {
      if (this.song.id) this.saveError.set('El título no puede quedar vacío.');
      return;
    }
    if (this.saveState() === 'saving') {
      this.saveAgain = true;
      return;
    }
    this.saveState.set('saving');
    const request: Observable<unknown> = this.song.id ? this.data.update(this.song) : this.ensureSaved();
    request.subscribe({
      next: () => {
        this.saveState.set('saved');
        if (this.saveAgain) {
          this.saveAgain = false;
          this.autosave();
        }
      },
      error: err => {
        this.saveAgain = false;
        this.saveState.set('idle');
        this.saveError.set('No se pudo guardar: ' + this.msg(err));
      },
    });
  }

  private msg(err: unknown) {
    const e = err as { error?: { detail?: string; message?: string }; message?: string; status?: number };
    return e?.error?.detail || e?.error?.message || e?.message || (e?.status ? `HTTP ${e.status}` : 'error desconocido');
  }
}

interface Playback {
  kind: 'track' | 'part';
  track?: Track;
  to?: number;
  windows: TrackWindow[];
}
