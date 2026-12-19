import { Component, ElementRef, Input, OnChanges, ViewChild, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { AdminService, Adjunto } from '../admin.service';

/**
 * Fotos de un artículo del inventario (las comparten todas sus unidades).
 * Siempre se ven en miniatura y se amplían al pulsarlas; con editable se pueden añadir y borrar.
 */
@Component({
  selector: 'app-fotos-articulo',
  template: `<section class="ap-section" aria-labelledby="fotos-titulo">
    <div class="fotos-head">
      <h3 id="fotos-titulo">{{ titulo }}</h3>
      @if (editable) {
        <span class="fotos-botones">
          <!-- Aparte del selector, que en Android solo abre la galería -->
          <label class="outline fotos-add solo-tactil" [class.busy]="subiendo()"
            >📷 Hacer foto
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              [disabled]="subiendo()"
              (change)="subir($event)"
          /></label>
          <label class="outline fotos-add" [class.busy]="subiendo()"
            >{{ subiendo() ? 'Subiendo…' : 'Añadir fotos' }}
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              multiple
              [disabled]="subiendo()"
              (change)="subir($event)"
          /></label>
        </span>
      }
    </div>
    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }
    @if (fotos().length) {
      <ul class="fotos-grid">
        @for (f of fotos(); track f.id) {
          <li>
            <button
              type="button"
              class="fotos-thumb"
              (click)="ampliar(f)"
              [attr.aria-label]="'Ampliar foto ' + f.nombre"
            >
              <img [src]="url(f)" [alt]="f.nombre" loading="lazy" />
            </button>
            @if (editable) {
              @if (confirmar() === f.id) {
                <span class="fotos-confirm">
                  <button
                    type="button"
                    class="danger"
                    (click)="borrar(f)"
                    [attr.aria-label]="'Confirmar borrado de la foto ' + f.nombre"
                  >
                    Borrar
                  </button>
                  <button type="button" class="outline" (click)="confirmar.set(null)">No</button>
                </span>
              } @else {
                <button
                  type="button"
                  class="icon-action fotos-del"
                  (click)="confirmar.set(f.id)"
                  title="Borrar foto"
                  [attr.aria-label]="'Borrar foto ' + f.nombre"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
                  </svg>
                </button>
              }
            }
          </li>
        }
      </ul>
    } @else {
      <p class="ap-empty">
        {{ editable ? 'Aún no hay fotos. Pulsa «Añadir fotos».' : 'Sin fotos.' }}
      </p>
    }

    <dialog #visor class="fotos-visor" (close)="ampliada.set(null)" aria-label="Foto ampliada">
      @if (ampliada(); as f) {
        <img [src]="url(f)" [alt]="f.nombre" />
        <div class="fotos-visor-bar">
          <span>{{ f.nombre }}</span>
          <button type="button" class="outline" (click)="visor.close()">Cerrar</button>
        </div>
      }
    </dialog>
  </section>`,
  styles: [
    `
      h3 {
        margin: 0;
        font-size: 16px;
      }
      .ap-empty {
        margin: 0;
        color: var(--muted);
        font-size: 13px;
      }
      .fotos-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px 12px;
        margin-bottom: 12px;
      }
      /* Ni el título ni los botones se parten: si no caben juntos, los botones bajan de línea */
      .fotos-head h3,
      .fotos-head :is(button, label) {
        white-space: nowrap;
      }
      .fotos-botones {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 8px;
      }
      .fotos-add {
        position: relative;
        display: inline-flex;
        align-items: center;
        padding: 8px 14px;
        border: 1px solid var(--border);
        border-radius: 999px;
        color: var(--color-brand);
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
      }
      .fotos-add.busy {
        opacity: 0.6;
        cursor: progress;
      }
      .fotos-add input {
        position: absolute;
        inset: 0;
        opacity: 0;
        cursor: inherit;
      }
      .fotos-add:focus-within {
        outline: 2px solid var(--color-brand);
        outline-offset: 2px;
      }
      .fotos-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
        gap: 10px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .fotos-grid li {
        position: relative;
      }
      .fotos-thumb {
        display: block;
        width: 100%;
        aspect-ratio: 1;
        padding: 0;
        overflow: hidden;
        border: 1px solid var(--border);
        border-radius: 12px;
        background: #fffdf8;
        cursor: zoom-in;
      }
      .fotos-thumb img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .fotos-del {
        position: absolute;
        top: 6px;
        right: 6px;
        background: #fffdf8e6;
      }
      .fotos-confirm {
        position: absolute;
        right: 6px;
        bottom: 6px;
        left: 6px;
        display: flex;
        gap: 4px;
      }
      .fotos-confirm button {
        flex: 1;
        padding: 4px 6px;
        font-size: 12px;
      }
      .fotos-visor {
        max-width: min(92vw, 1100px);
        max-height: 92vh;
        padding: 12px;
        border: 0;
        border-radius: 16px;
      }
      .fotos-visor::backdrop {
        background: #1a0f0acc;
      }
      .fotos-visor img {
        display: block;
        max-width: 100%;
        max-height: calc(92vh - 90px);
        margin: 0 auto;
        object-fit: contain;
      }
      .fotos-visor-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-top: 10px;
        font-size: 13px;
      }
    `,
  ],
})
export class FotosArticulo implements OnChanges {
  private api = inject(AdminService);
  @Input({ required: true }) articuloId!: number;
  @Input() editable = false;
  @Input() titulo = 'Fotos';
  @ViewChild('visor') visor?: ElementRef<HTMLDialogElement>;

  fotos = signal<Adjunto[]>([]);
  subiendo = signal(false);
  error = signal('');
  confirmar = signal<number | null>(null);
  ampliada = signal<Adjunto | null>(null);

  ngOnChanges() {
    this.confirmar.set(null);
    this.error.set('');
    this.cargar();
  }

  url = (f: Adjunto) => `${this.api.base}/adjuntos/${f.id}`;

  cargar() {
    this.api.fotos(this.articuloId).subscribe({
      next: (f) => this.fotos.set(f),
      error: () => this.fotos.set([]),
    });
  }

  subir(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const archivos = Array.from(input.files ?? []);
    input.value = '';
    if (!archivos.length) return;
    this.subiendo.set(true);
    this.error.set('');
    forkJoin(archivos.map((f) => this.api.subirFoto(this.articuloId, f))).subscribe({
      next: () => {
        this.subiendo.set(false);
        this.cargar();
      },
      error: (e) => {
        this.subiendo.set(false);
        this.error.set(e.error?.detail || 'No se pudo subir la foto');
        this.cargar();
      },
    });
  }

  borrar(f: Adjunto) {
    this.api.remove('adjuntos', f.id).subscribe({
      next: () => {
        this.confirmar.set(null);
        this.fotos.update((l) => l.filter((x) => x.id !== f.id));
      },
      error: (e) => this.error.set(e.error?.detail || 'No se pudo borrar la foto'),
    });
  }

  ampliar(f: Adjunto) {
    this.ampliada.set(f);
    this.visor?.nativeElement.showModal();
  }
}
