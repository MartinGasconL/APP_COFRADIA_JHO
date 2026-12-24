import { Component, ElementRef, EventEmitter, Input, Output, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface TimeRange { start: number; end: number; }

export function formatTime(seconds: number) {
  const [whole, decimals] = Math.max(0, seconds || 0).toFixed(2).split('.');
  const minutes = String(Math.floor(+whole / 60)).padStart(2, '0');
  const secs = String(+whole % 60).padStart(2, '0');
  const fraction = decimals.replace(/0+$/, '');
  return fraction ? `${minutes}:${secs},${fraction}` : `${minutes}:${secs}`;
}

export function roundToHundredths(seconds: number) {
  return Math.round((+seconds || 0) * 100) / 100;
}

const roundToTenth = (seconds: number) => Math.round(seconds * 10) / 10;

/**
 * Barra de reproducción para delimitar una parte sobre el eje temporal de la canción.
 *
 * - La barra completa mide `duration` segundos (azul).
 * - Las regiones de otras partes salen en gris y no se pueden pisar.
 * - Se arrastra cada límite por separado, o el cuerpo de la región para mover ambos a la vez.
 * - `position` (si llega) pinta el cabezal de reproducción.
 */
@Component({
  selector: 'app-part-range-bar',
  imports: [CommonModule],
  template: `
<div class="prb">
  <div class="prb-track" #track (pointerdown)="onTrackDown($event)">
    <div class="prb-fill"></div>
    @for (b of occupied; track $index) {
      <div class="prb-blocked" [style.left.%]="pct(b.start)" [style.width.%]="pct(b.end - b.start)"></div>
    }
    <div class="prb-region" [style.left.%]="pct(start)" [style.width.%]="pct(end - start)"
         (pointerdown)="down($event, 'body')">
      <span class="prb-handle l" [title]="'Inicio: ' + fmt(start)" (pointerdown)="down($event, 'l')"></span>
      <span class="prb-handle r" [title]="'Final: ' + fmt(end)" (pointerdown)="down($event, 'r')"></span>
    </div>
    @if (showHead()) { <div class="prb-head" [style.left.%]="pct(shownPosition())"></div> }
  </div>
  @if (position !== null) {
    <div class="prb-scrub" #scrub role="slider" tabindex="0"
         aria-label="Posición de la reproducción"
         [attr.aria-valuemin]="0" [attr.aria-valuemax]="duration"
         [attr.aria-valuenow]="shownPosition()" [attr.aria-valuetext]="fmt(shownPosition())"
         (pointerdown)="scrubDown($event)" (keydown)="scrubKey($event)">
      <div class="prb-scrub-done" [style.width.%]="pct(shownPosition())"></div>
      <div class="prb-knob" [style.left.%]="pct(shownPosition())"></div>
    </div>
  }
  <div class="prb-ruler">
    <span>00:00</span>
    <b>{{ fmt(start) }} — {{ fmt(end) }}</b>
    <span>{{ fmt(duration) }}</span>
  </div>
  <small class="prb-help">El corte es la línea oscura de cada borde: arrastra el asa blanca para moverlo. Con el círculo dorado avanzas o retrocedes la reproducción.</small>
</div>
  `,
  styles: [`
    .prb{display:grid;gap:6px;user-select:none}
    .prb-track{position:relative;height:44px;border-radius:8px;background:var(--tint);overflow:hidden;touch-action:none}
    .prb-fill{position:absolute;inset:0;background:linear-gradient(#fdeeee,var(--tint))}
    .prb-blocked{position:absolute;top:0;bottom:0;background:repeating-linear-gradient(45deg,#cbd5e1,#cbd5e1 6px,#b8c2d0 6px,#b8c2d0 12px);border-left:1px solid #94a3b8;border-right:1px solid #94a3b8}
    .prb-region{position:absolute;top:0;bottom:0;background:var(--blue);opacity:.9;border-radius:4px;cursor:grab;box-shadow:0 0 0 2px var(--navy) inset}
    .prb-region:active{cursor:grabbing}
    .prb-handle{position:absolute;top:0;bottom:0;width:16px;background:#fff;cursor:ew-resize;touch-action:none}
    .prb-handle::after{content:'';position:absolute;top:50%;left:50%;width:4px;height:14px;margin:-7px 0 0 -2px;border-left:1px solid var(--blue);border-right:1px solid var(--blue)}
    .prb-handle.l{left:0;border-left:3px solid var(--navy);border-radius:0 3px 3px 0}
    .prb-handle.r{right:0;border-right:3px solid var(--navy);border-radius:3px 0 0 3px}
    .prb-help{font-size:11px;color:var(--muted)}
    .prb-head{position:absolute;top:-2px;bottom:-2px;width:2px;background:var(--gold);box-shadow:0 0 0 1px var(--navy),0 0 4px rgba(0,0,0,.4)}
    .prb-scrub{position:relative;height:30px;cursor:pointer;touch-action:none;outline:none}
    .prb-scrub::before{content:'';position:absolute;left:0;right:0;top:13px;height:4px;border-radius:2px;background:var(--tint)}
    .prb-scrub-done{position:absolute;left:0;top:13px;height:4px;border-radius:2px;background:var(--gold)}
    .prb-knob{position:absolute;top:5px;width:20px;height:20px;margin-left:-10px;border-radius:50%;background:var(--gold);box-shadow:0 0 0 1px var(--navy),0 1px 3px rgba(0,0,0,.25)}
    .prb-scrub:focus-visible .prb-knob{box-shadow:0 0 0 2px var(--navy),0 0 0 4px var(--gold)}
    .prb-ruler{display:flex;justify-content:space-between;font-size:11px;color:var(--muted)}
    .prb-ruler b{color:var(--blue);font-variant-numeric:tabular-nums}
  `],
})
export class PartRangeBar {
  @Input() duration = 0;
  @Input() start = 0;
  @Input() end = 0;
  @Input() occupied: TimeRange[] = [];
  @Input() set position(value: number | null) {
    this._position = value;
    this.pendingSeek = null;
  }
  get position() {
    return this._position;
  }
  private _position: number | null = null;
  private pendingSeek: number | null = null;

  @Output() startChange = new EventEmitter<number>();
  @Output() endChange = new EventEmitter<number>();
  @Output() seek = new EventEmitter<number>();

  @ViewChild('track', { static: true }) trackRef!: ElementRef<HTMLElement>;
  @ViewChild('scrub') scrubRef?: ElementRef<HTMLElement>;

  private readonly gap = 0.1;
  private scrubbing = signal<number | null>(null);
  private drag?: { mode: 'l' | 'r' | 'body'; x0: number; s0: number; e0: number; width: number };

  pct(seconds: number) {
    return this.duration > 0 ? Math.max(0, Math.min(100, (seconds / this.duration) * 100)) : 0;
  }

  fmt = formatTime;

  shownPosition() {
    return this.scrubbing() ?? this.pendingSeek ?? this.position ?? 0;
  }

  showHead() {
    const p = this.shownPosition();
    return this.position != null && p > 0 && p <= this.duration;
  }

  scrubDown(event: PointerEvent) {
    if (!this.duration || !this.scrubRef) return;
    event.preventDefault();
    this.scrubRef.nativeElement.focus();
    this.scrubbing.set(this.secondsAt(event.clientX));
    window.addEventListener('pointermove', this.scrubMove);
    window.addEventListener('pointerup', this.scrubUp);
  }

  private scrubMove = (event: PointerEvent) => {
    this.scrubbing.set(this.secondsAt(event.clientX));
  };

  private scrubUp = () => {
    window.removeEventListener('pointermove', this.scrubMove);
    window.removeEventListener('pointerup', this.scrubUp);
    const seconds = this.scrubbing();
    this.scrubbing.set(null);
    if (seconds !== null) this.seek.emit(seconds);
  };

  scrubKey(event: KeyboardEvent) {
    const step = event.shiftKey ? 0.1 : 1;
    const now = this.shownPosition();
    const target = { ArrowLeft: now - step, ArrowRight: now + step, Home: 0, End: this.duration }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.pendingSeek = clamp(roundToTenth(target), 0, this.duration);
    this.seek.emit(this.pendingSeek);
  }

  private secondsAt(clientX: number) {
    const rect = this.scrubRef!.nativeElement.getBoundingClientRect();
    return clamp(roundToTenth(((clientX - rect.left) / rect.width) * this.duration), 0, this.duration);
  }

  onTrackDown(_: PointerEvent) {
    // Click en zona libre: no hace nada (se arrastran los límites o la región).
  }

  down(event: PointerEvent, mode: 'l' | 'r' | 'body') {
    event.stopPropagation();
    event.preventDefault();
    this.drag = { mode, x0: event.clientX, s0: this.start, e0: this.end, width: this.end - this.start };
    window.addEventListener('pointermove', this.move);
    window.addEventListener('pointerup', this.up);
  }

  private move = (event: PointerEvent) => {
    if (!this.drag || !this.duration) return;
    const rectW = this.trackRef.nativeElement.getBoundingClientRect().width;
    const delta = ((event.clientX - this.drag.x0) / rectW) * this.duration;
    const blocks = [...this.occupied].sort((a, b) => a.start - b.start);
    const floor = blocks.filter(b => b.end <= this.drag!.s0).reduce((m, b) => Math.max(m, b.end), 0);
    const ceil = blocks.filter(b => b.start >= this.drag!.e0).reduce((m, b) => Math.min(m, b.start), this.duration);

    if (this.drag.mode === 'l') {
      const s = clamp(roundToTenth(this.drag.s0 + delta), floor, this.end - this.gap);
      this.startChange.emit(s);
    } else if (this.drag.mode === 'r') {
      const e = clamp(roundToTenth(this.drag.e0 + delta), this.start + this.gap, ceil);
      this.endChange.emit(e);
    } else {
      const s = clamp(roundToTenth(this.drag.s0 + delta), floor, ceil - this.drag.width);
      this.startChange.emit(s);
      this.endChange.emit(roundToTenth(s + this.drag.width));
    }
  };

  private up = () => {
    this.drag = undefined;
    window.removeEventListener('pointermove', this.move);
    window.removeEventListener('pointerup', this.up);
  };
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(v, max));
}
