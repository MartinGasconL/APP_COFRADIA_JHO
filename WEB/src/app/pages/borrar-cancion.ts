import { Component, Input, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DataService } from '../data.service';

@Component({
  selector: 'app-borrar-cancion',
  template: `
    <section class="card section danger-zone">
      <h2>{{ draft ? 'Borrar borrador' : 'Quitar del repertorio' }}</h2>
      <p class="section-help">
        {{
          draft
            ? 'Se borran la canción, sus partes y su audio. No se puede deshacer.'
            : 'La canción deja de verse en el repertorio.'
        }}
      </p>
      @if (error()) {
        <p class="save-error" role="alert">{{ error() }}</p>
      }
      <div class="danger-actions">
        @if (confirming()) {
          <button type="button" class="danger-btn" (click)="remove()" [disabled]="busy()">
            {{ busy() ? 'Quitando…' : draft ? 'Sí, borrar' : 'Sí, quitar' }}
          </button>
          <button type="button" class="outline" (click)="confirming.set(false)">Cancelar</button>
        } @else {
          <button type="button" class="danger-outline" (click)="confirming.set(true)">
            {{ draft ? 'Borrar borrador' : 'Quitar del repertorio' }}
          </button>
        }
      </div>
    </section>
  `,
})
export class BorrarCancion {
  private data = inject(DataService);
  private router = inject(Router);

  @Input({ required: true }) songId!: number;
  @Input() draft = false;
  @Input({ required: true }) volverA!: string;

  confirming = signal(false);
  busy = signal(false);
  error = signal('');

  remove() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.data.remove(this.songId).subscribe({
      next: () => this.router.navigateByUrl(this.volverA),
      error: () => {
        this.busy.set(false);
        this.error.set('No se pudo quitar la canción. Inténtalo de nuevo.');
      },
    });
  }
}
