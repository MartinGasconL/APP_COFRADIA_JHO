import { ElegirUbicacion } from './elegir-ubicacion';
import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService, CatalogoOpcion, RepartoUbicacion, today } from '../admin.service';

/**
 * Bloque «Ubicaciones» de un artículo que se lleva por cantidad: cuántas unidades hay en cada sitio
 * y el botón para mover una cantidad concreta de uno a otro.
 */
@Component({
  selector: 'app-reparto-ubicaciones',
  imports: [ElegirUbicacion, FormsModule],
  template: `<section aria-labelledby="reparto-titulo">
    <div class="rep-head">
      <h3 id="reparto-titulo">Ubicaciones</h3>
      @if (reparto.length && !abierto()) {
        <button type="button" class="outline" (click)="abrir()">Cambiar ubicación</button>
      }
    </div>
    @if (reparto.length) {
      <ul class="rep-list">
        @for (r of reparto; track r.ubicacion) {
          <li>
            <span>{{ r.ubicacion || 'Sin ubicación' }}</span
            ><strong>{{ r.cantidad }}</strong>
          </li>
        }
      </ul>
    } @else {
      <p class="rep-empty">No hay existencias que ubicar.</p>
    }

    @if (abierto()) {
      <form class="admin-form rep-form" (ngSubmit)="mover()" #f="ngForm">
        <div class="admin-fields">
          <label
            >De
            <select name="origen" [(ngModel)]="origen" (ngModelChange)="cambiaOrigen()">
              @for (r of reparto; track r.ubicacion) {
                <option [ngValue]="r.ubicacion">
                  {{ r.ubicacion || 'Sin ubicación' }} ({{ r.cantidad }})
                </option>
              }
            </select>
          </label>
          <label
            >A
            <app-elegir-ubicacion
              name="destino"
              [(ngModel)]="destino"
              required
              etiqueta="A"
              textoVacio="Elige ubicación…"
              [excluir]="origen"
            />
          </label>
          <label
            >Cantidad (máx. {{ maximo() }})
            <input
              type="number"
              name="cantidadMover"
              min="1"
              [max]="maximo()"
              step="1"
              [(ngModel)]="cantidad"
              required
          /></label>
          <label>Fecha<input type="date" name="fechaMover" [(ngModel)]="fecha" required /></label>
          <label class="rep-notas"
            >Notas<input name="notasMover" [(ngModel)]="notas" placeholder="Opcional"
          /></label>
        </div>
        @if (error()) {
          <p role="alert" class="admin-error">{{ error() }}</p>
        }
        <div class="admin-actions">
          <button type="button" class="outline" (click)="abierto.set(false)">Cancelar</button>
          <button class="primary-btn" [disabled]="f.invalid || guardando()">Mover</button>
        </div>
      </form>
    }
  </section>`,
  styles: [
    `
      .rep-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px 12px;
        margin-bottom: 12px;
      }
      /* Ni el título ni los botones se parten: si no caben juntos, los botones bajan de línea */
      .rep-head h3,
      .rep-head :is(button, label) {
        white-space: nowrap;
      }
      h3 {
        margin: 0;
        font-size: 16px;
      }
      .rep-empty {
        margin: 0;
        color: var(--muted);
        font-size: 13px;
      }
      .rep-list {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .rep-list li {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 8px 14px;
        border: 1px solid var(--border);
        border-radius: 999px;
        background: #fffdf8b3;
      }
      .rep-form {
        margin-top: 14px;
        padding: 16px;
        border: 1px solid var(--border);
        border-radius: 16px;
      }
      .rep-notas {
        grid-column: 1 / -1;
      }
      /* En el móvil el formulario va sin recuadro propio: ya está dentro de la tarjeta */
      @media (max-width: 560px) {
        .rep-form {
          padding: 0;
          border: 0;
          background: none;
        }
      }
    `,
  ],
})
export class RepartoUbicaciones implements OnChanges {
  private api = inject(AdminService);
  @Input({ required: true }) articuloId!: number;
  @Input({ transform: (r: RepartoUbicacion[] | null | undefined) => r ?? [] })
  reparto: RepartoUbicacion[] = [];
  @Input() ubicaciones: CatalogoOpcion[] = [];
  @Output() movido = new EventEmitter<void>();

  abierto = signal(false);
  guardando = signal(false);
  error = signal('');
  origen: string | null = null;
  destino: string | null = null;
  cantidad = 1;
  fecha = today();
  notas = '';

  ngOnChanges(c: SimpleChanges) {
    if (c['articuloId'] || c['reparto']) this.abierto.set(false);
  }

  destinos = () => this.ubicaciones.filter((u) => u.nombre !== this.origen);
  maximo = () => this.reparto.find((r) => r.ubicacion === this.origen)?.cantidad ?? 0;

  abrir() {
    this.origen = this.reparto[0].ubicacion;
    this.destino = null;
    this.cantidad = 1;
    this.fecha = today();
    this.notas = '';
    this.error.set('');
    this.abierto.set(true);
  }

  cambiaOrigen() {
    if (this.destino === this.origen) this.destino = null;
  }

  mover() {
    this.guardando.set(true);
    this.error.set('');
    this.api
      .registrarMovimiento(this.articuloId, {
        tipo: 'TRASLADO',
        fecha: this.fecha,
        cantidad: this.cantidad,
        importeUnitario: null,
        socioId: null,
        contraparte: null,
        notas: this.notas.trim() || null,
        ubicacion: this.origen,
        ubicacionDestino: this.destino,
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          this.abierto.set(false);
          this.movido.emit();
        },
        error: (e) => {
          this.guardando.set(false);
          this.error.set(e.error?.detail || 'No se pudo cambiar la ubicación');
        },
      });
  }
}
