import { Component, ElementRef, OnDestroy, inject, viewChild } from '@angular/core';
import { AudioEngine } from '../audio-engine';
import { formatTime } from './part-range-bar';

@Component({
  selector: 'app-barra-posicion',
  host: { class: 'seek-bar' },
  template: `
    <span>{{ fmt(engine.position()) }}</span>
    <div
      class="seek-track"
      #track
      role="slider"
      tabindex="0"
      aria-label="Posición de la canción"
      [attr.aria-valuemin]="0"
      [attr.aria-valuemax]="engine.duration()"
      [attr.aria-valuenow]="engine.position()"
      [attr.aria-valuetext]="fmt(engine.position())"
      (pointerdown)="down($event)"
      (keydown)="key($event)"
    >
      <div class="seek-done" [style.width.%]="pct()"></div>
      <div class="seek-knob" [style.left.%]="pct()"></div>
    </div>
    <span>{{ fmt(engine.duration()) }}</span>
  `,
})
export class BarraPosicion implements OnDestroy {
  readonly engine = inject(AudioEngine);
  private track = viewChild.required<ElementRef<HTMLElement>>('track');
  fmt = formatTime;

  pct() {
    const d = this.engine.duration();
    return d ? (this.engine.position() / d) * 100 : 0;
  }

  down(event: PointerEvent) {
    event.preventDefault();
    this.track().nativeElement.focus();
    this.seekAt(event.clientX);
    window.addEventListener('pointermove', this.move);
    window.addEventListener('pointerup', this.up);
  }

  private move = (event: PointerEvent) => this.seekAt(event.clientX);

  private up = () => {
    window.removeEventListener('pointermove', this.move);
    window.removeEventListener('pointerup', this.up);
  };

  private seekAt(clientX: number) {
    const rect = this.track().nativeElement.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    this.engine.seek(ratio * this.engine.duration());
  }

  key(event: KeyboardEvent) {
    const now = this.engine.position();
    const target = { ArrowLeft: now - 5, ArrowRight: now + 5, Home: 0, End: this.engine.duration() }[
      event.key
    ];
    if (target === undefined) return;
    event.preventDefault();
    this.engine.seek(target);
  }

  ngOnDestroy() {
    this.up();
  }
}

const RATES = [0.75, 1, 1.25, 1.5];

@Component({
  selector: 'app-boton-velocidad',
  template: `
    <button
      type="button"
      class="rate-btn"
      [attr.aria-label]="'Velocidad ' + label() + '. Pulsa para cambiarla'"
      (click)="next()"
    >
      {{ label() }}
    </button>
  `,
})
export class BotonVelocidad {
  readonly engine = inject(AudioEngine);

  label() {
    return String(this.engine.rate()).replace('.', ',') + '×';
  }

  next() {
    const i = RATES.indexOf(this.engine.rate());
    this.engine.setRate(RATES[(i + 1) % RATES.length]);
  }
}
