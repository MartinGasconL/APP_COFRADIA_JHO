import { Component, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AdminService, Adjunto, CatalogoOpcion, Socio, today } from '../admin.service';
import {
  Apunte,
  ApunteNuevo,
  ESTADOS_GASTO,
  EstadoGasto,
  FormaPago,
  GastosService,
  TipoApunte,
} from '../gastos.service';
import { TemporadaService, fechaLarga } from '../temporada.service';

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
type Quien = 'SOCIO' | 'COMERCIO' | 'OTRO';
const MAXIMO = 20 * 1024 * 1024;

/** Pestaña «Gastos» de una temporada: dinero que entra (abonos) y que sale (gastos), con justificantes. */
@Component({
  imports: [FormsModule],
  template: `<section class="admin-workspace">
    <div class="gas-actions">
      <button type="button" class="outline" (click)="nuevo('ABONO')" [disabled]="!temporadaId()">
        Nuevo abono
      </button>
      <button
        type="button"
        class="primary-btn"
        (click)="nuevo('GASTO')"
        [disabled]="!temporadaId()"
      >
        Nuevo gasto
      </button>
    </div>

    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }

    <div class="admin-stats gas-stats">
      <div class="stat-card">
        <span>Abonos</span><strong class="gas-in">{{ eur(totales().abonos) }}</strong>
      </div>
      <div class="stat-card">
        <span>Gastos</span><strong class="gas-out">{{ eur(totales().gastos) }}</strong>
      </div>
      <div class="stat-card">
        <span>Saldo</span>
        <strong>{{ eur(totales().abonos - totales().gastos) }}</strong>
        <small
          >Efectivo {{ eur(totales().efectivo) }} · Transferencia
          {{ eur(totales().transferencia) }}</small
        >
      </div>
      <div class="stat-card">
        <span>Pendiente</span>
        <strong>{{ eur(totales().pendiente) }}</strong>
        <small
          >Por devolver {{ eur(totales().adelantado) }} · Por pagar {{ eur(totales().porPagar) }} ·
          Por cargar {{ eur(totales().porCargar) }}</small
        >
      </div>
    </div>

    <section class="glass-panel admin-panel" aria-label="Gastos y abonos">
      <div class="admin-filters">
        <label
          >Buscar
          <input
            type="search"
            [ngModel]="query()"
            (ngModelChange)="query.set($event)"
            placeholder="Título, descripción o nombre"
          />
        </label>
        <label
          >Tipo
          <select [ngModel]="tipo()" (ngModelChange)="tipo.set($event)">
            <option value="">Todos</option>
            <option value="GASTO">Gastos</option>
            <option value="ABONO">Abonos</option>
          </select>
        </label>
        <label
          >Estado
          <select [ngModel]="estado()" (ngModelChange)="estado.set($event)">
            <option value="">Todos</option>
            @for (e of estados; track e.valor) {
              <option [value]="e.valor">{{ e.nombre }}</option>
            }
          </select>
        </label>
        <label
          >Forma de pago
          <select [ngModel]="pago()" (ngModelChange)="pago.set($event)">
            <option value="">Todas</option>
            <option value="EFECTIVO">Efectivo</option>
            <option value="TRANSFERENCIA">Transferencia</option>
          </select>
        </label>
      </div>

      @if (loading()) {
        <p role="status">Cargando…</p>
      } @else {
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Concepto</th>
                <th>Pago</th>
                <th>Justificantes</th>
                <th class="gas-num">Importe</th>
                <th><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              @for (a of filtrados(); track a.id) {
                <tr class="gas-fila-ver" (click)="ver(a)">
                  <td class="gas-corto solo-escritorio">{{ fecha(a.fecha) }}</td>
                  <td class="gas-concepto">
                    <button
                      type="button"
                      class="gas-abrir"
                      (click)="ver(a); $event.stopPropagation()"
                      [attr.aria-label]="'Ver ' + a.titulo"
                    >
                      {{ a.titulo }}
                    </button>
                    @if (a.tipo === 'GASTO') {
                      <span
                        class="status-pill gas-estado"
                        [attr.data-state]="nombreEstado(a.estado)"
                        >{{ nombreEstado(a.estado) }}</span
                      >
                    }
                    <small
                      >{{ a.tipo === 'GASTO' ? 'A' : 'De' }} {{ nombre(a) }}
                      @if (hechoPor(a); as h) {
                        · Hecho por {{ h }}
                      }
                    </small>
                    <span class="fila-sub" aria-hidden="true"
                      >{{ a.tipo === 'GASTO' ? 'A' : 'De' }} {{ nombre(a) }}
                      @if (hechoPor(a); as h) {
                        · hecho por {{ h }}
                      }
                      · {{ fecha(a.fecha) }} · {{ nombrePago(a.formaPago) }}</span
                    >
                    @if (a.descripcion) {
                      <small class="gas-desc">{{ a.descripcion }}</small>
                    }
                  </td>
                  <td class="gas-corto solo-escritorio">{{ nombrePago(a.formaPago) }}</td>
                  <td class="gas-just" [class.gas-vacio]="!a.adjuntos.length">
                    @for (f of a.adjuntos; track f.id) {
                      <a
                        class="gas-file"
                        [href]="api.ver(f)"
                        target="_blank"
                        rel="noopener"
                        (click)="$event.stopPropagation()"
                        >{{ f.nombre }}</a
                      >
                    } @empty {
                      —
                    }
                  </td>
                  <td
                    class="gas-num"
                    [class.gas-in]="a.tipo === 'ABONO'"
                    [class.gas-out]="a.tipo === 'GASTO'"
                  >
                    <strong>{{ a.tipo === 'ABONO' ? '+' : '−' }}{{ eur(a.importe) }}</strong>
                  </td>
                  <td (click)="$event.stopPropagation()">
                    <span class="row-actions">
                      @if (confirmar() === a.id) {
                        <button
                          type="button"
                          class="icon-action danger"
                          (click)="borrar(a)"
                          title="Confirmar borrado"
                          [attr.aria-label]="'Confirmar borrado de ' + a.titulo"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M5 12l5 5L20 7" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          class="icon-action"
                          (click)="confirmar.set(null)"
                          title="Cancelar"
                          aria-label="Cancelar"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M6 6l12 12M18 6L6 18" />
                          </svg>
                        </button>
                      } @else {
                        <button
                          type="button"
                          class="icon-action"
                          (click)="editar(a)"
                          title="Editar"
                          [attr.aria-label]="'Editar ' + a.titulo"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          class="icon-action danger"
                          (click)="confirmar.set(a.id)"
                          title="Borrar"
                          [attr.aria-label]="'Borrar ' + a.titulo"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                          </svg>
                        </button>
                      }
                    </span>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6">
                    {{
                      apuntes().length
                        ? 'No hay resultados con estos filtros.'
                        : 'Aún no hay gastos ni abonos en esta temporada.'
                    }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>

    <!-- Ficha de un gasto o abono: solo lectura, con las fotos en miniatura -->
    <dialog
      #ficha
      class="admin-dialog gas-ficha"
      aria-labelledby="gas-ficha-titulo"
      (close)="viendo.set(null)"
    >
      @if (viendo(); as a) {
        <header class="gas-ficha-cab">
          <div>
            <p class="eyebrow">{{ a.tipo === 'GASTO' ? 'Gasto' : 'Abono' }}</p>
            <h2 id="gas-ficha-titulo">
              {{ a.titulo }}
              @if (a.tipo === 'GASTO') {
                <span class="status-pill gas-estado" [attr.data-state]="nombreEstado(a.estado)">{{
                  nombreEstado(a.estado)
                }}</span>
              }
            </h2>
          </div>
          <button type="button" class="primary-btn" (click)="editarDesdeFicha(a)">Editar</button>
          <button
            type="button"
            class="icon-action"
            (click)="ficha.close()"
            title="Cerrar"
            aria-label="Cerrar"
          >
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>

        <p
          class="gas-ficha-importe"
          [class.gas-in]="a.tipo === 'ABONO'"
          [class.gas-out]="a.tipo === 'GASTO'"
        >
          {{ a.tipo === 'ABONO' ? '+' : '−' }}{{ eur(a.importe) }}
        </p>

        <section class="gas-tarjeta" aria-labelledby="gas-ficha-datos">
          <h3 id="gas-ficha-datos">Datos</h3>
          <dl class="gas-datos">
            <div>
              <dt>Fecha</dt>
              <dd>{{ fecha(a.fecha) }}</dd>
            </div>
            <div>
              <dt>{{ a.tipo === 'GASTO' ? 'Pagado a' : 'Recibido de' }}</dt>
              <dd>{{ nombre(a) }}</dd>
            </div>
            <div>
              <dt>Forma de pago</dt>
              <dd>{{ nombrePago(a.formaPago) }}</dd>
            </div>
            @if (a.tipo === 'GASTO') {
              <div>
                <dt>{{ a.estado === 'ADELANTADO' ? 'Adelantado por' : 'Hecho por' }}</dt>
                <dd>{{ hechoPor(a) || '—' }}</dd>
              </div>
            }
            @if (a.descripcion) {
              <div class="gas-datos-ancho">
                <dt>Descripción</dt>
                <dd class="gas-ficha-desc">{{ a.descripcion }}</dd>
              </div>
            }
          </dl>
        </section>

        <section class="gas-tarjeta" aria-labelledby="gas-ficha-just">
          <h3 id="gas-ficha-just">Justificantes</h3>
          @if (!a.adjuntos.length) {
            <p class="gas-vacio-txt">Sin justificantes.</p>
          } @else {
            @if (imagenes(a).length) {
              <ul class="gas-miniaturas">
                @for (f of imagenes(a); track f.id) {
                  <li>
                    <button
                      type="button"
                      (click)="ampliar(f)"
                      [attr.aria-label]="'Ampliar foto ' + f.nombre"
                    >
                      <img [src]="api.ver(f)" [alt]="f.nombre" loading="lazy" />
                    </button>
                  </li>
                }
              </ul>
            }
            @for (f of documentos(a); track f.id) {
              <a class="gas-doc" [href]="api.ver(f)" target="_blank" rel="noopener"
                ><svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 3h8l4 4v14H6zM14 3v4h4" /></svg
                >{{ f.nombre }}</a
              >
            }
          }
        </section>
      }
    </dialog>

    <dialog #visor class="gas-visor" (close)="ampliada.set(null)" aria-label="Foto ampliada">
      @if (ampliada(); as f) {
        <img [src]="api.ver(f)" [alt]="f.nombre" />
        <div class="gas-visor-bar">
          <span>{{ f.nombre }}</span>
          <button type="button" class="outline" (click)="visor.close()">Cerrar</button>
        </div>
      }
    </dialog>

    <dialog
      #dialogo
      class="admin-dialog gas-dialog"
      aria-labelledby="gas-titulo"
      (cancel)="guardando() && $event.preventDefault()"
      (close)="abierto.set(false)"
    >
      @if (abierto()) {
        <h2 id="gas-titulo">
          {{ id ? 'Editar' : 'Nuevo' }} {{ draft.tipo === 'GASTO' ? 'gasto' : 'abono' }}
        </h2>
        <form (ngSubmit)="guardar()" #f="ngForm">
          <div class="admin-fields">
            <label class="gas-wide"
              >Título<input
                name="titulo"
                [(ngModel)]="draft.titulo"
                required
                maxlength="150"
                autofocus
            /></label>
            <label
              >Importe (€)<input
                type="number"
                name="importe"
                inputmode="decimal"
                min="0.01"
                step="0.01"
                [(ngModel)]="draft.importe"
                required
            /></label>
            <label
              >Fecha<input type="date" name="fecha" [(ngModel)]="draft.fecha" required
            /></label>
            <label
              >Tipo
              <select name="tipo" [(ngModel)]="draft.tipo">
                <option value="GASTO">Gasto</option>
                <option value="ABONO">Abono</option>
              </select>
            </label>
            <label
              >Forma de pago
              <select name="formaPago" [(ngModel)]="draft.formaPago">
                <option value="EFECTIVO">Efectivo</option>
                <option value="TRANSFERENCIA">Transferencia</option>
              </select>
            </label>
            @if (draft.tipo === 'GASTO') {
              <label
                >Estado
                <select name="estado" [(ngModel)]="draft.estado">
                  @for (e of estados; track e.valor) {
                    <option [ngValue]="e.valor">{{ e.nombre }}</option>
                  }
                </select>
              </label>
              <fieldset class="gas-wide gas-quien">
                <legend>
                  {{ draft.estado === 'ADELANTADO' ? 'Adelantado por' : 'Hecho por' }}
                  @if (draft.estado !== 'ADELANTADO') {
                    <small>(opcional)</small>
                  }
                </legend>
                <div class="gas-opciones">
                  @for (q of autores; track q.valor) {
                    <label [class.on]="autor() === q.valor"
                      ><input
                        type="radio"
                        name="autor"
                        [value]="q.valor"
                        [ngModel]="autor()"
                        (ngModelChange)="autor.set($event)"
                      />{{ q.nombre }}</label
                    >
                  }
                </div>
                @if (autor() === 'SOCIO') {
                  <select
                    name="hechoPorSocio"
                    aria-label="Socio que lo hizo"
                    [(ngModel)]="draft.hechoPorSocioId"
                    [required]="draft.estado === 'ADELANTADO'"
                  >
                    <option [ngValue]="null">
                      {{ draft.estado === 'ADELANTADO' ? 'Elige un socio…' : 'Sin indicar' }}
                    </option>
                    @for (s of socios(); track s.numeroSocio) {
                      <option [ngValue]="s.numeroSocio">{{ s.nombre }} {{ s.apellidos }}</option>
                    }
                  </select>
                } @else {
                  <input
                    name="hechoPor"
                    aria-label="Nombre de quien lo hizo"
                    placeholder="Nombre"
                    maxlength="150"
                    [(ngModel)]="draft.hechoPor"
                    [required]="draft.estado === 'ADELANTADO'"
                  />
                }
              </fieldset>
            }
            <fieldset class="gas-wide gas-quien">
              <legend>{{ draft.tipo === 'GASTO' ? 'Pagado a' : 'Recibido de' }}</legend>
              <div class="gas-opciones">
                @for (q of quienes; track q.valor) {
                  <label [class.on]="quien() === q.valor"
                    ><input
                      type="radio"
                      name="quien"
                      [value]="q.valor"
                      [ngModel]="quien()"
                      (ngModelChange)="quien.set($event)"
                    />{{ q.nombre }}</label
                  >
                }
              </div>
              @switch (quien()) {
                @case ('SOCIO') {
                  <select name="socio" aria-label="Socio" [(ngModel)]="draft.socioId" required>
                    <option [ngValue]="null">Elige un socio…</option>
                    @for (s of socios(); track s.numeroSocio) {
                      <option [ngValue]="s.numeroSocio">{{ s.nombre }} {{ s.apellidos }}</option>
                    }
                  </select>
                }
                @case ('COMERCIO') {
                  <!-- El alta de un comercio ocupa el sitio del desplegable: sin otra ventana encima. -->
                  @if (nuevoComercio() === null) {
                    <div class="gas-fila">
                      <select
                        name="comercio"
                        aria-label="Comercio"
                        [(ngModel)]="draft.comercio"
                        required
                      >
                        <option [ngValue]="null">Elige un comercio…</option>
                        @for (c of comercios(); track c.id) {
                          <option [ngValue]="c.nombre">{{ c.nombre }}</option>
                        }
                      </select>
                      <button
                        type="button"
                        class="outline"
                        (click)="nuevoComercio.set('')"
                        aria-label="Añadir comercio"
                      >
                        Añadir
                      </button>
                    </div>
                  } @else {
                    <div class="gas-fila">
                      <input
                        #campoComercio
                        aria-label="Nombre del nuevo comercio"
                        placeholder="Nombre del comercio"
                        maxlength="100"
                        [ngModel]="nuevoComercio()"
                        (ngModelChange)="nuevoComercio.set($event)"
                        [ngModelOptions]="{ standalone: true }"
                        (keydown.enter)="$event.preventDefault(); anadirComercio()"
                        (keydown.escape)="
                          $event.preventDefault(); $event.stopPropagation(); nuevoComercio.set(null)
                        "
                      />
                      <button
                        type="button"
                        class="primary-btn"
                        (click)="anadirComercio()"
                        [disabled]="!nuevoComercio()!.trim() || guardando()"
                        aria-label="Guardar comercio"
                      >
                        Añadir
                      </button>
                      <button
                        type="button"
                        class="outline"
                        (click)="nuevoComercio.set(null)"
                        aria-label="Cancelar comercio nuevo"
                      >
                        Cancelar
                      </button>
                    </div>
                  }
                }
                @case ('OTRO') {
                  <input
                    name="contraparte"
                    aria-label="Nombre"
                    placeholder="Persona, entidad…"
                    maxlength="150"
                    [(ngModel)]="draft.contraparte"
                    required
                  />
                }
              }
            </fieldset>
            <label class="gas-wide"
              >Descripción<textarea
                name="descripcion"
                rows="3"
                [(ngModel)]="draft.descripcion"
                maxlength="10000"
                placeholder="Opcional"
              ></textarea>
            </label>
          </div>

          <section class="gas-files" aria-labelledby="gas-just">
            <div class="gas-files-head">
              <h3 id="gas-just">Justificantes</h3>
              <span class="gas-botones">
                <!-- Aparte del selector, que en Android solo abre la galería -->
                <label class="gas-add solo-tactil"
                  >📷 Hacer foto
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    (change)="elegir($event)"
                /></label>
                <label class="gas-add"
                  >Añadir foto o PDF
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    (change)="elegir($event)"
                /></label>
              </span>
            </div>
            <ul>
              @for (a of actuales(); track a.id) {
                <li>
                  <a [href]="api.ver(a)" target="_blank" rel="noopener">{{ a.nombre }}</a>
                  <button
                    type="button"
                    class="outline"
                    (click)="quitar(a)"
                    [attr.aria-label]="'Quitar ' + a.nombre"
                  >
                    Quitar
                  </button>
                </li>
              }
              @for (p of pendientes(); track p) {
                <li>
                  <span>{{ p.name }}</span>
                  <button
                    type="button"
                    class="outline"
                    (click)="descartar(p)"
                    [attr.aria-label]="'Quitar ' + p.name"
                  >
                    Quitar
                  </button>
                </li>
              }
            </ul>
            @if (!actuales().length && !pendientes().length) {
              <p>Foto del tique o factura en PDF (máx. 20 MB cada una).</p>
            }
          </section>

          @if (formError()) {
            <p role="alert" class="admin-error">{{ formError() }}</p>
          }
          <div class="admin-actions">
            <button
              type="button"
              class="outline"
              (click)="dialogo.close()"
              [disabled]="guardando()"
            >
              Cancelar
            </button>
            <button
              class="primary-btn"
              [disabled]="
                f.invalid ||
                guardando() ||
                (quien() === 'COMERCIO' && nuevoComercio() !== null) ||
                faltaAutor()
              "
            >
              {{ guardando() ? 'Guardando…' : 'Guardar' }}
            </button>
          </div>
        </form>
      }
    </dialog>
  </section>`,
  styles: [
    `
      .gas-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 10px;
      }
      .stat-card small,
      td small {
        display: block;
        color: var(--muted);
        font-size: 12px;
        font-weight: 400;
      }
      .stat-card small {
        grid-column: 1 / -1;
      }
      .gas-desc {
        white-space: pre-line;
      }
      .gas-corto {
        white-space: nowrap;
      }
      .gas-num {
        text-align: right;
        white-space: nowrap;
      }
      .gas-in {
        color: #166534;
      }
      .gas-out {
        color: #b91c1c;
      }
      td a.gas-file {
        display: flex !important;
        min-height: 28px !important;
        font-size: 13px;
      }
      .gas-dialog {
        width: min(640px, calc(100vw - 32px));
      }
      .gas-dialog .admin-fields {
        grid-template-columns: 1fr 1fr;
      }
      .gas-wide {
        grid-column: 1 / -1;
      }
      /* Cuatro cifras: Abonos, Gastos, Saldo y Pendiente */
      .gas-stats {
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
      }
      .gas-estado {
        margin-left: 8px;
        padding: 1px 8px;
        font-size: 12px;
        vertical-align: 1px;
      }
      .gas-quien legend small {
        color: var(--muted);
        font-weight: 400;
      }
      /* Lista: toda la fila abre la ficha */
      .gas-fila-ver {
        cursor: pointer;
      }
      .gas-abrir {
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        font-weight: 700;
        text-align: left;
        cursor: pointer;
      }
      @media (hover: hover) {
        .gas-abrir:hover {
          text-decoration: underline;
        }
      }
      /* Ficha de solo lectura */
      .gas-ficha {
        --ancho-ficha: 640px;
        width: min(640px, calc(100vw - 32px));
      }
      .gas-ficha[open] {
        display: grid;
        gap: 16px;
      }
      .gas-ficha-cab {
        position: sticky;
        top: -24px;
        z-index: 2;
        display: flex;
        align-items: center;
        gap: 10px;
        margin: -24px -24px 0;
        padding: 16px 16px 12px 24px;
        border-bottom: 1px solid var(--border);
        background: var(--surface-solid);
      }
      .gas-ficha-cab > div {
        flex: 1;
        min-width: 0;
      }
      .gas-ficha-cab .eyebrow {
        margin: 0;
      }
      .gas-ficha-cab h2 {
        margin: 0;
        font-size: 20px;
        line-height: 1.25;
        overflow-wrap: anywhere;
      }
      .gas-ficha-importe {
        margin: 0;
        font-size: 28px;
        font-weight: 700;
      }
      .gas-tarjeta {
        padding: 16px 18px;
        border: 1px solid var(--border);
        border-radius: var(--radius-control);
        background: var(--surface-soft);
      }
      .gas-tarjeta h3 {
        margin: 0 0 12px;
        font-size: 16px;
      }
      .gas-datos {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px 20px;
        margin: 0;
      }
      .gas-datos dt {
        color: var(--muted);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
      }
      .gas-datos dd {
        margin: 4px 0 0;
        font-weight: 600;
        overflow-wrap: anywhere;
      }
      .gas-datos-ancho {
        grid-column: 1 / -1;
      }
      .gas-ficha-desc {
        font-weight: 400 !important;
        white-space: pre-wrap;
      }
      .gas-vacio-txt {
        margin: 0;
        color: var(--muted);
        font-size: 14px;
      }
      .gas-miniaturas {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
        gap: 10px;
        margin: 0 0 10px;
        padding: 0;
        list-style: none;
      }
      .gas-miniaturas button {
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
      .gas-miniaturas img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .gas-doc {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 40px;
        color: var(--color-brand);
        font-weight: 600;
        overflow-wrap: anywhere;
      }
      .gas-doc svg {
        flex: none;
        width: 20px;
        height: 20px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linejoin: round;
      }
      .gas-visor {
        max-width: min(92vw, 1100px);
        max-height: 92vh;
        padding: 12px;
        border: 0;
        border-radius: 16px;
      }
      .gas-visor::backdrop {
        background: #1a0f0acc;
      }
      .gas-visor img {
        display: block;
        max-width: 100%;
        max-height: calc(92vh - 90px);
        margin: 0 auto;
        object-fit: contain;
      }
      .gas-visor-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-top: 10px;
        font-size: 13px;
        overflow-wrap: anywhere;
      }
      .gas-visor-bar button {
        flex: none;
        white-space: nowrap;
      }
      .gas-quien {
        display: grid;
        gap: 10px;
        min-width: 0;
        margin: 0;
        padding: 0;
        border: 0;
      }
      .gas-quien legend {
        margin-bottom: 8px;
        padding: 0;
        font-size: 14px;
        font-weight: 700;
      }
      .gas-opciones,
      .gas-fila {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .gas-opciones label {
        position: relative;
        display: inline-flex;
        align-items: center;
        min-height: 40px;
        padding: 0 16px;
        border: 1px solid var(--border);
        border-radius: 999px;
        cursor: pointer;
      }
      .gas-opciones label.on {
        border-color: var(--color-brand);
        background: var(--color-brand);
        color: #fff;
      }
      .gas-opciones label:focus-within {
        outline: 2px solid var(--color-brand);
        outline-offset: 2px;
      }
      .gas-opciones input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
      .gas-fila > :is(select, input) {
        flex: 1 1 200px;
        width: auto;
      }
      .gas-files {
        margin-top: 18px;
        padding: 14px 16px;
        border: 1px solid var(--border);
        border-radius: 16px;
      }
      .gas-files-head,
      .gas-files li {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .gas-files h3 {
        margin: 0;
        font-size: 15px;
      }
      .gas-files p {
        margin: 10px 0 0;
        color: var(--muted);
        font-size: 13px;
      }
      .gas-files ul {
        display: grid;
        gap: 8px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .gas-files li:first-child {
        margin-top: 12px;
      }
      .gas-files li > :first-child {
        min-width: 0;
        overflow-wrap: anywhere;
        font-size: 14px;
      }
      .gas-files li a {
        color: var(--color-brand);
        font-weight: 600;
      }
      .gas-botones {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 8px;
      }
      .gas-add {
        position: relative;
        display: inline-flex !important;
        align-items: center;
        min-height: 40px;
        padding: 0 14px;
        border: 1px solid var(--border);
        border-radius: 999px;
        color: var(--color-brand);
      }
      .gas-add input {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        min-height: 0;
        opacity: 0;
        cursor: pointer;
      }
      .gas-add:focus-within {
        outline: 2px solid var(--color-brand);
        outline-offset: 2px;
      }
      @media (max-width: 600px) {
        /* Como el inventario: concepto e importe arriba; quién, fecha y pago debajo, en pequeño */
        .admin-table tbody tr {
          flex-wrap: wrap;
          align-items: baseline;
          column-gap: 10px;
        }
        td.gas-concepto {
          flex: 1 1 0;
          min-width: 0;
          color: var(--color-brand);
          font-size: 16px;
          line-height: 1.5;
        }
        td.gas-concepto > small:not(.gas-desc) {
          display: none;
        }
        td.gas-concepto .gas-desc {
          font-size: 13px;
        }
        td.gas-num {
          flex: none;
          font-size: 16px;
        }
        /* Los justificantes se ven en la ficha del gasto, no en la lista */
        td.gas-just {
          display: none;
        }
        .gas-dialog .admin-fields {
          grid-template-columns: 1fr;
        }
        .gas-files-head {
          flex-wrap: wrap;
        }
        .gas-botones {
          justify-content: flex-start;
        }
      }
    `,
  ],
})
export class Gastos {
  readonly api = inject(GastosService);
  private admin = inject(AdminService);
  @ViewChild('dialogo') dialogo!: ElementRef<HTMLDialogElement>;
  @ViewChild('ficha') ficha!: ElementRef<HTMLDialogElement>;
  @ViewChild('visor') visor!: ElementRef<HTMLDialogElement>;
  /** Apunte abierto en su ficha de solo lectura, y foto ampliada. */
  viendo = signal<Apunte | null>(null);
  ampliada = signal<Adjunto | null>(null);

  temporadaId = signal<number | null>(null);
  apuntes = signal<Apunte[]>([]);
  socios = signal<Socio[]>([]);
  comercios = signal<CatalogoOpcion[]>([]);
  readonly quienes: { valor: Quien; nombre: string }[] = [
    { valor: 'SOCIO', nombre: 'Socio' },
    { valor: 'COMERCIO', nombre: 'Comercio' },
    { valor: 'OTRO', nombre: 'Otro' },
  ];
  quien = signal<Quien>('COMERCIO');
  readonly estados = ESTADOS_GASTO;
  readonly autores: { valor: 'SOCIO' | 'OTRO'; nombre: string }[] = [
    { valor: 'SOCIO', nombre: 'Socio' },
    { valor: 'OTRO', nombre: 'Otra persona' },
  ];
  autor = signal<'SOCIO' | 'OTRO'>('SOCIO');
  /** Nombre que se está escribiendo para un comercio nuevo; null = se muestra el desplegable. */
  nuevoComercio = signal<string | null>(null);
  @ViewChild('campoComercio') set campoComercio(campo: ElementRef<HTMLInputElement> | undefined) {
    campo?.nativeElement.focus();
  }
  loading = signal(true);
  error = signal('');
  confirmar = signal<number | null>(null);
  query = signal('');
  tipo = signal<TipoApunte | ''>('');
  pago = signal<FormaPago | ''>('');
  estado = signal<EstadoGasto | ''>('');

  abierto = signal(false);
  guardando = signal(false);
  formError = signal('');
  id: number | null = null;
  draft: ApunteNuevo = this.vacio('GASTO');
  /** Justificantes ya subidos, por subir y por quitar: todo se aplica al guardar. */
  actuales = signal<Adjunto[]>([]);
  pendientes = signal<File[]>([]);
  private quitados: number[] = [];

  /** De toda la temporada, sin filtros. Se suma en céntimos para no arrastrar decimales. */
  totales = computed(() => {
    const suma = (apuntes: Apunte[], conSigno = false) =>
      apuntes.reduce(
        (n, a) => n + Math.round(a.importe * 100) * (conSigno && a.tipo === 'GASTO' ? -1 : 1),
        0,
      ) / 100;
    const todos = this.apuntes();
    const gastos = (e: EstadoGasto) =>
      suma(todos.filter((a) => a.tipo === 'GASTO' && a.estado === e));
    const adelantado = gastos('ADELANTADO');
    const porPagar = gastos('PENDIENTE_PAGO');
    const porCargar = gastos('PENDIENTE_CARGO');
    return {
      adelantado,
      porPagar,
      porCargar,
      pendiente:
        (Math.round(adelantado * 100) + Math.round(porPagar * 100) + Math.round(porCargar * 100)) /
        100,
      abonos: suma(todos.filter((a) => a.tipo === 'ABONO')),
      gastos: suma(todos.filter((a) => a.tipo === 'GASTO')),
      efectivo: suma(
        todos.filter((a) => a.formaPago === 'EFECTIVO'),
        true,
      ),
      transferencia: suma(
        todos.filter((a) => a.formaPago === 'TRANSFERENCIA'),
        true,
      ),
    };
  });
  filtrados = computed(() => {
    const q = this.query().trim().toLocaleLowerCase();
    return this.apuntes().filter(
      (a) =>
        (!this.tipo() || a.tipo === this.tipo()) &&
        (!this.pago() || a.formaPago === this.pago()) &&
        (!this.estado() || (a.tipo === 'GASTO' && a.estado === this.estado())) &&
        `${a.titulo} ${a.descripcion ?? ''} ${this.nombre(a)}`.toLocaleLowerCase().includes(q),
    );
  });

  eur = (n: number) => euros.format(n);
  fecha = fechaLarga;
  nombre = (a: Apunte) => a.socioNombre ?? a.comercio ?? a.contraparte ?? '';
  nombrePago = (p: FormaPago) => (p === 'EFECTIVO' ? 'Efectivo' : 'Transferencia');
  nombreEstado = (e: EstadoGasto) => this.estados.find((x) => x.valor === e)?.nombre ?? e;
  hechoPor = (a: Apunte) => a.hechoPorNombre ?? a.hechoPor;
  /** Un adelanto necesita saber a quién devolvérselo. */
  faltaAutor = () =>
    this.draft.tipo === 'GASTO' &&
    this.draft.estado === 'ADELANTADO' &&
    !(this.autor() === 'SOCIO' ? this.draft.hechoPorSocioId : this.draft.hechoPor?.trim());

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('temporada');
    inject(TemporadaService)
      .detalle(!id || id === 'actual' ? 'actual' : Number(id))
      .subscribe({
        next: (t) => {
          this.temporadaId.set(t.id);
          this.cargar();
        },
        error: () => this.loading.set(false), // el aviso lo da la ficha de la temporada
      });
    this.admin
      .list<Socio>('socios')
      .subscribe({ next: (s) => this.socios.set(s), error: () => this.socios.set([]) });
    this.admin.list<CatalogoOpcion>('catalogos/comercios').subscribe({
      next: (c) => this.comercios.set(c),
      error: () => this.comercios.set([]),
    });
  }

  cargar() {
    this.api.lista(this.temporadaId()!).subscribe({
      next: (a) => {
        this.apuntes.set(a);
        this.loading.set(false);
        this.error.set('');
      },
      error: (e) => {
        this.loading.set(false);
        this.error.set(e.error?.detail || 'No se pudieron cargar los gastos');
      },
    });
  }

  ver(a: Apunte) {
    this.viendo.set(a);
    this.ficha.nativeElement.showModal();
  }
  editarDesdeFicha(a: Apunte) {
    this.ficha.nativeElement.close();
    this.editar(a);
  }
  ampliar(f: Adjunto) {
    this.ampliada.set(f);
    this.visor.nativeElement.showModal();
  }
  imagenes = (a: Apunte) => a.adjuntos.filter((f) => f.tipo?.startsWith('image/'));
  documentos = (a: Apunte) => a.adjuntos.filter((f) => !f.tipo?.startsWith('image/'));

  nuevo(tipo: TipoApunte) {
    this.abrir(null, this.vacio(tipo), []);
  }

  editar(a: Apunte) {
    const { tipo, fecha, titulo, descripcion, importe, formaPago, socioId, comercio, contraparte } =
      a;
    const { estado, hechoPorSocioId, hechoPor } = a;
    this.abrir(
      a.id,
      {
        tipo,
        fecha,
        titulo,
        descripcion,
        importe,
        formaPago,
        socioId,
        comercio,
        contraparte,
        estado,
        hechoPorSocioId,
        hechoPor,
      },
      a.adjuntos,
    );
  }

  private abrir(id: number | null, draft: ApunteNuevo, adjuntos: Adjunto[]) {
    this.id = id;
    this.draft = draft;
    // Lo habitual: los gastos son en comercios y los abonos, de socios.
    this.quien.set(
      draft.socioId
        ? 'SOCIO'
        : draft.comercio
          ? 'COMERCIO'
          : draft.contraparte
            ? 'OTRO'
            : draft.tipo === 'GASTO'
              ? 'COMERCIO'
              : 'SOCIO',
    );
    this.autor.set(draft.hechoPor ? 'OTRO' : 'SOCIO');
    this.nuevoComercio.set(null);
    this.actuales.set(adjuntos);
    this.pendientes.set([]);
    this.quitados = [];
    this.formError.set('');
    this.abierto.set(true);
    this.dialogo.nativeElement.showModal();
  }

  elegir(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    const grande = files.find((f) => f.size > MAXIMO);
    this.formError.set(grande ? `«${grande.name}» supera los 20 MB.` : '');
    this.pendientes.update((p) => [...p, ...files.filter((f) => f.size <= MAXIMO)]);
  }
  descartar(f: File) {
    this.pendientes.update((p) => p.filter((x) => x !== f));
  }
  quitar(a: Adjunto) {
    this.quitados.push(a.id);
    this.actuales.update((l) => l.filter((x) => x.id !== a.id));
  }

  anadirComercio() {
    const nombre = this.nuevoComercio()?.trim();
    if (!nombre || this.guardando()) return;
    const elegir = (c: string) => {
      this.draft.comercio = c;
      this.nuevoComercio.set(null);
    };
    // Si ya está en la lista, se elige en vez de dar error por repetido.
    const igual = this.comercios().find(
      (c) => c.nombre.toLocaleLowerCase() === nombre.toLocaleLowerCase(),
    );
    if (igual) return elegir(igual.nombre);
    this.guardando.set(true);
    this.formError.set('');
    this.admin.save<CatalogoOpcion>('catalogos/comercios', null, { nombre }).subscribe({
      next: (c) => {
        this.guardando.set(false);
        this.comercios.update((l) =>
          [...l, c].sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')),
        );
        elegir(c.nombre);
      },
      error: (e) => {
        this.guardando.set(false);
        this.formError.set(e.error?.detail || 'No se pudo añadir el comercio');
      },
    });
  }

  async guardar() {
    this.guardando.set(true);
    this.formError.set('');
    let guardado = false;
    try {
      const a = await firstValueFrom(
        this.api.guardar(this.temporadaId()!, this.id, {
          ...this.draft,
          titulo: this.draft.titulo.trim(),
          descripcion: this.draft.descripcion?.trim() || null,
          socioId: this.quien() === 'SOCIO' ? this.draft.socioId : null,
          comercio: this.quien() === 'COMERCIO' ? this.draft.comercio : null,
          contraparte: this.quien() === 'OTRO' ? this.draft.contraparte : null,
          hechoPorSocioId: this.autor() === 'SOCIO' ? this.draft.hechoPorSocioId : null,
          hechoPor: this.autor() === 'OTRO' ? this.draft.hechoPor?.trim() || null : null,
        }),
      );
      // Ya existe: si falla un archivo, reintentar no crea otro apunte ni repite los subidos.
      this.id = a.id;
      guardado = true;
      while (this.quitados.length) {
        await firstValueFrom(this.api.quitarAdjunto(this.quitados[0]), { defaultValue: null });
        this.quitados.shift();
      }
      for (const f of this.pendientes()) {
        const subido = await firstValueFrom(this.api.subir(a.id, f));
        this.descartar(f);
        this.actuales.update((l) => [...l, subido]);
      }
      this.dialogo.nativeElement.close();
    } catch (e) {
      const detalle = (e as { error?: { detail?: string } }).error?.detail;
      this.formError.set(
        guardado
          ? `Los datos se han guardado, pero falló un justificante${detalle ? ` (${detalle})` : ''}. Pulsa Guardar para reintentarlo.`
          : detalle || 'No se pudo guardar',
      );
    } finally {
      this.guardando.set(false);
      if (guardado) this.cargar();
    }
  }

  borrar(a: Apunte) {
    this.api.borrar(a.id).subscribe({
      next: () => {
        this.confirmar.set(null);
        this.cargar();
      },
      error: (e) => {
        this.confirmar.set(null);
        this.error.set(e.error?.detail || 'No se pudo borrar');
      },
    });
  }

  private vacio(tipo: TipoApunte): ApunteNuevo {
    return {
      tipo,
      fecha: today(),
      titulo: '',
      descripcion: null,
      importe: null,
      formaPago: 'EFECTIVO',
      socioId: null,
      comercio: null,
      contraparte: null,
      estado: 'PAGADO',
      hechoPorSocioId: null,
      hechoPor: null,
    };
  }
}
