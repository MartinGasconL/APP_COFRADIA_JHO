import { Component, Input } from '@angular/core';
import { TramoUbicacion } from '../admin.service';

const fechas = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** Bloque «Ubicaciones» de la ficha de una unidad con código: por dónde ha pasado, desde y hasta cuándo. */
@Component({
  selector: 'app-rastro-ubicaciones',
  template: `<section class="ap-section" aria-labelledby="ap-ubicaciones">
    <h3 id="ap-ubicaciones">Ubicaciones</h3>
    @if (!tramos.length) {
      <p class="ap-empty">Aún no consta ninguna ubicación.</p>
    } @else {
      <ol class="ubi-trail">
        @for (t of tramos; track $index) {
          <li [class.actual]="!t.hasta">
            <span class="ubi-dot" aria-hidden="true"></span>
            <div>
              <p class="ubi-name">
                {{ t.ubicacion || 'Sin ubicación' }}
                @if (!t.hasta) {
                  <span class="ubi-now">actual</span>
                }
              </p>
              <p class="inv-meta">
                {{
                  t.hasta
                    ? 'Del ' + fecha(t.desde) + ' al ' + fecha(t.hasta)
                    : 'Desde el ' + fecha(t.desde)
                }}
                @if (t.registradoPor) {
                  · registrado por {{ t.registradoPor }}
                }
              </p>
            </div>
          </li>
        }
      </ol>
    }
  </section>`,
  styles: [
    `
      h3 {
        margin: 0 0 12px;
        font-size: 16px;
      }
      .ap-empty {
        margin: 0;
        color: var(--muted);
        font-size: 13px;
      }
      .ubi-trail {
        display: grid;
        gap: 0;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .ubi-trail li {
        position: relative;
        display: grid;
        grid-template-columns: 22px 1fr;
        gap: 10px;
        padding-bottom: 14px;
      }
      /* Línea que une los puntos del rastro */
      .ubi-trail li:not(:last-child)::before {
        content: '';
        position: absolute;
        top: 16px;
        bottom: 0;
        left: 6px;
        width: 2px;
        background: var(--border);
      }
      .ubi-dot {
        width: 14px;
        height: 14px;
        margin-top: 3px;
        border: 2px solid var(--muted);
        border-radius: 50%;
        background: var(--surface-solid, #fff);
      }
      .actual .ubi-dot {
        border-color: var(--color-brand);
        background: var(--color-brand);
      }
      .ubi-name {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0;
        font-weight: 700;
      }
      .ubi-now {
        padding: 1px 8px;
        border-radius: 999px;
        background: var(--color-brand);
        color: #fff;
        font-size: 11px;
        font-weight: 700;
      }
      .inv-meta {
        margin: 2px 0 0;
        color: var(--muted);
        font-size: 13px;
      }
    `,
  ],
})
export class RastroUbicaciones {
  /** Admite que falte (respuestas antiguas de la API): se trata como lista vacía. */
  @Input({ transform: (t: TramoUbicacion[] | null | undefined) => t ?? [] })
  tramos: TramoUbicacion[] = [];
  fecha = (iso: string) => fechas.format(new Date(iso));
}
