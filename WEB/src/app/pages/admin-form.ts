import { ElegirUbicacion } from './elegir-ubicacion';
import { Component, ViewChild, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { PrestamoHitos } from './prestamo-hitos';
import { TemporadaResumen, TemporadaService, fechaLarga } from '../temporada.service';
import {
  AdminService,
  Adjunto,
  Articulo,
  CatalogoOpcion,
  Kind,
  Material,
  Prestamo,
  Socio,
  paths,
  today,
} from '../admin.service';

@Component({
  imports: [ElegirUbicacion, FormsModule, RouterLink, PrestamoHitos],
  template: ` <section class="admin-workspace">
    <header class="admin-heading">
      <div>
        <a [routerLink]="listado()">← Volver al listado</a>
        <h1>{{ titulo() }}</h1>
      </div>
      @if (id) {
        <button type="button" class="outline" (click)="remove()" [disabled]="saving()">
          {{ kind === 'socios' ? 'Dar de baja y ocultar socio' : 'Eliminar ' + label }}
        </button>
      }
    </header>
    @if (error()) {
      <p role="alert" class="admin-error">{{ error() }}</p>
    }
    @if (message()) {
      <p role="status">{{ message() }}</p>
    }
    @if (loading()) {
      <p role="status">Cargando…</p>
    } @else {
      @if (kind === 'prestamos') {
        @if (id) {
          <app-prestamo-hitos
            #seguimiento
            [prestamoId]="id"
            [materiales]="materials()"
            [bloqueado]="!!form.dirty || tocado"
            (cambio)="prestamo = $event"
          />
        } @else {
          <p class="glass-panel admin-panel">
            Guarda el préstamo con sus piezas y después podrás registrar la entrega, la fianza y la
            devolución, con su texto y sus fotos.
          </p>
        }
      }
      <form class="glass-panel admin-panel admin-form" #form="ngForm" (ngSubmit)="save(form)">
        @switch (kind) {
          @case ('socios') {
            <div class="admin-fields">
              <label
                >Nombre<input name="nombre" [(ngModel)]="socio.nombre" required maxlength="150"
              /></label>
              <label
                >Apellidos<input name="apellidos" [(ngModel)]="socio.apellidos" maxlength="150"
              /></label>
              <label
                >Email<input
                  name="email"
                  type="email"
                  email
                  [(ngModel)]="socio.email"
                  maxlength="254"
              /></label>
              <label
                >Dirección<input name="direccion" [(ngModel)]="socio.direccion" maxlength="500"
              /></label>
              <label
                >Tipo de socio<select name="tipoSocio" [(ngModel)]="socio.tipoSocio">
                  <option [ngValue]="null">Sin especificar</option>
                  @for (t of tiposSocio(); track t.id) {
                    <option [value]="t.nombre">{{ t.nombre }}</option>
                  }
                </select></label
              >
              <label
                >Estado<select name="estado" [(ngModel)]="socio.estado">
                  <option value="activo">Activo</option>
                  <option value="baja">Baja</option>
                </select></label
              >
              <label
                >Fecha de alta<input
                  name="fechaAlta"
                  type="date"
                  [(ngModel)]="socio.fechaAlta"
                  required
              /></label>
              <label
                >Fecha de firma de tratamiento de datos<input
                  name="fechaFirma"
                  type="date"
                  [(ngModel)]="socio.fechaFirma"
              /></label>
              <label class="admin-check"
                ><input type="checkbox" name="junta" [(ngModel)]="socio.junta" />Miembro de la
                junta</label
              >
            </div>
            <h2>Asignaciones por temporada</h2>
            @for (a of socio.asignaciones; track $index; let i = $index) {
              <fieldset class="admin-line">
                <legend>Temporada {{ a.temporada }}</legend>
                <div class="admin-fields">
                  <label
                    >Temporada<input
                      type="number"
                      [name]="'temporada' + i"
                      [(ngModel)]="a.temporada"
                      required
                      min="1900"
                      max="2200"
                  /></label>
                  <label
                    >Instrumento<select
                      [name]="'instrumento' + i"
                      [(ngModel)]="a.instrumento"
                      (ngModelChange)="a.desfase = null"
                      required
                    >
                      <option value="" disabled>Selecciona un instrumento</option>
                      @for (instrumento of instrumentos(); track instrumento.id) {
                        <option [value]="instrumento.nombre">{{ instrumento.nombre }}</option>
                      }
                    </select></label
                  >
                  <label
                    >Desfase<select
                      [name]="'desfase' + i"
                      [(ngModel)]="a.desfase"
                      [disabled]="!permiteDesfase(a.instrumento)"
                    >
                      <option [ngValue]="null">Sin desfase</option>
                      <option>A</option>
                      <option>B</option>
                    </select></label
                  >
                </div>
                <button type="button" class="outline" (click)="socio.asignaciones.splice(i, 1)">
                  Quitar temporada {{ a.temporada }}
                </button>
              </fieldset>
            }
            <button type="button" class="outline" (click)="addAssignment()">
              Añadir temporada
            </button>
            <label
              >Notas<textarea name="notas" [(ngModel)]="socio.notas" maxlength="10000"></textarea>
            </label>
          }
          @case ('materiales') {
            <div class="admin-fields">
              <label
                >Artículo<select name="articuloId" [(ngModel)]="material.articuloId" required>
                  <option [ngValue]="0" disabled>Selecciona un artículo</option>
                  @for (a of articles(); track a.id) {
                    <option [ngValue]="a.id">{{ a.nombre }}</option>
                  }
                </select></label
              >
              <label
                >Identificador<input
                  name="identificador"
                  [(ngModel)]="material.identificador"
                  maxlength="50"
                  placeholder="Se genera al guardar si lo dejas vacío"
              /></label>
              <label
                >Grupo de edad<select name="grupoEdad" [(ngModel)]="material.grupoEdad" required>
                  @for (g of ['Adulto', 'Infantil', 'Cadete']; track g) {
                    <option>{{ g }}</option>
                  }
                </select></label
              >
              <label>Talla<input name="talla" [(ngModel)]="material.talla" maxlength="50" /></label>
              <label
                >Estado de conservación<select name="estado" [(ngModel)]="material.estado">
                  @for (s of ['disponible', 'roto', 'descatalogado']; track s) {
                    <option>{{ s }}</option>
                  }
                </select></label
              >
              <label
                >Ubicación / Quién lo guarda
                <app-elegir-ubicacion
                  name="ubicacion"
                  [(ngModel)]="material.ubicacion"
                  etiqueta="Ubicación / Quién lo guarda"
                  textoVacio="Sin especificar"
              /></label>
            </div>
            @if (!articles().length) {
              <p>
                Crea primero un artículo en el <a [routerLink]="path">catálogo del inventario</a>.
              </p>
            }
            @if (material.prestado) {
              <p class="status-pill" data-state="prestado">Prestado</p>
            }
            <label
              >Notas<textarea
                name="notas"
                [(ngModel)]="material.notas"
                maxlength="10000"
              ></textarea>
            </label>
          }
          @case ('prestamos') {
            <p>
              Estado:
              <span class="status-pill" [attr.data-state]="loanState()">{{ loanState() }}</span>
            </p>
            <div class="admin-fields">
              <label
                >Socio<select name="socioId" [(ngModel)]="prestamo.socioId" required>
                  <option [ngValue]="0" disabled>Selecciona un socio</option>
                  @if (id && !hasSocio()) {
                    <option [ngValue]="prestamo.socioId">
                      {{ prestamo.socioNombre || 'Socio' }} (baja)
                    </option>
                  }
                  @for (s of socios(); track s.numeroSocio) {
                    <option
                      [ngValue]="s.numeroSocio"
                      [disabled]="s.estado === 'baja' && s.numeroSocio !== prestamo.socioId"
                    >
                      {{ s.nombre }} {{ s.apellidos }}
                    </option>
                  }
                </select></label
              >
              <label
                >Temporada<select name="temporadaId" [(ngModel)]="prestamo.temporadaId" required>
                  <option [ngValue]="null" disabled>Selecciona una temporada</option>
                  @for (t of temporadas(); track t.id) {
                    <option [ngValue]="t.id">{{ t.anio }}{{ t.actual ? ' (actual)' : '' }}</option>
                  }
                </select></label
              >
            </div>
            <h2>Piezas del préstamo</h2>
            @for (l of prestamo.lineas; track $index; let i = $index) {
              <fieldset class="admin-line">
                <legend>{{ codigo(l.materialId) || 'Elige la pieza' }}</legend>
                <div class="admin-fields">
                  <label
                    >Material<select
                      [name]="'material' + i"
                      [(ngModel)]="l.materialId"
                      (ngModelChange)="recalculate()"
                      [disabled]="!!l.fechaPrestamo"
                      required
                    >
                      <option [ngValue]="0" disabled>Selecciona una pieza</option>
                      @for (m of materials(); track m.id) {
                        <option [ngValue]="m.id" [disabled]="unavailable(m, i)">
                          {{ m.identificador }} · {{ articleName(m.articuloId) }} ·
                          {{ m.prestado ? 'prestado' : m.estado }}
                        </option>
                      }
                    </select></label
                  >
                </div>
                @if (l.fechaPrestamo) {
                  <p>
                    Entregada el {{ fecha(l.fechaPrestamo)
                    }}{{ l.fechaDevolucion ? ' y devuelta el ' + fecha(l.fechaDevolucion) : '' }}.
                  </p>
                }
                <button
                  type="button"
                  class="outline"
                  (click)="prestamo.lineas.splice(i, 1); tocado = true; recalculate()"
                  [disabled]="!!l.fechaPrestamo"
                >
                  Quitar {{ codigo(l.materialId) || 'esta pieza' }}
                </button>
              </fieldset>
            }
            <button type="button" class="outline" (click)="addLine()">Añadir pieza</button>
            <h2>Fianza y justificante</h2>
            <p>
              Fianza sugerida: {{ suggested() }} € ({{ depositRate() }} € por pieza cuyo artículo
              requiere fianza).
            </p>
            <div class="admin-fields">
              <label
                >Importe de fianza (€)<input
                  type="number"
                  name="fianzaImporte"
                  [(ngModel)]="prestamo.fianzaImporte"
                  (ngModelChange)="manualDeposit = true"
                  min="0"
                  max="99999999.99"
                  step="0.01"
                  placeholder="Sin importe registrado" /></label
              ><button class="outline" type="button" (click)="manualDeposit = false; recalculate()">
                Usar fianza sugerida
              </button>
              <label class="admin-check"
                ><input
                  type="checkbox"
                  name="justificante"
                  [(ngModel)]="prestamo.justificanteFirmado"
                />Justificante firmado</label
              >
            </div>
            <label
              >Notas<textarea
                name="notas"
                [(ngModel)]="prestamo.notas"
                maxlength="10000"
              ></textarea>
            </label>
          }
        }
        <div class="admin-actions">
          <button class="primary-btn" [disabled]="form.invalid || saving() || !validSelection()">
            {{ saving() ? 'Guardando…' : 'Guardar' }}</button
          ><a class="outline" [routerLink]="listado()">Cancelar</a>
        </div>
      </form>
      @if (kind !== 'materiales') {
        <section class="glass-panel admin-panel">
          <h2>
            {{
              kind === 'socios'
                ? 'Ficha de tratamiento de datos'
                : 'Justificante escaneado y otros archivos'
            }}
          </h2>
          @if (!id) {
            <p>Guarda la ficha para añadir archivos.</p>
          } @else {
            <p>PDF, JPG, PNG o WEBP. Máximo 95 MB por archivo.</p>
            <div class="admin-fields">
              <label
                >Subir archivo<input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  (change)="upload($event)"
                  [disabled]="uploading()"
              /></label>
              <label class="admin-camera solo-tactil"
                >📷 Hacer foto<input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  (change)="upload($event)"
                  [disabled]="uploading()"
              /></label>
            </div>
            @if (uploading()) {
              <p role="status">Subiendo archivo…</p>
            }
            <ul class="admin-attachments">
              @for (a of attachments(); track a.id) {
                <li class="attachment-chip">
                  <a [href]="api.base + '/adjuntos/' + a.id">📎 {{ a.nombre }}</a
                  ><button
                    class="outline"
                    (click)="deleteAttachment(a)"
                    [attr.aria-label]="'Eliminar adjunto ' + a.nombre"
                  >
                    Eliminar
                  </button>
                </li>
              } @empty {
                <li>No hay archivos adjuntos.</li>
              }
            </ul>
          }
        </section>
      }
    }
  </section>`,
})
export class AdminForm {
  api = inject(AdminService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  kind = this.route.snapshot.data['kind'] as Kind;
  id = Number(this.route.snapshot.paramMap.get('id')) || null;
  path = paths[this.kind];
  /** A dónde vuelve la ficha: los préstamos, a la pestaña de su temporada. */
  listado() {
    const desde = this.route.snapshot.queryParamMap.get('temporada');
    // Un socio abierto desde una temporada vuelve a la pestaña de socios de esa temporada.
    if (this.kind === 'socios' && desde) return `/administracion/temporadas/${desde}/socios`;
    if (this.kind !== 'prestamos') return this.path;
    const t =
      this.prestamo.temporadaId || this.route.snapshot.queryParamMap.get('temporada') || 'actual';
    return `/administracion/temporadas/${t}/prestamos`;
  }
  label = this.kind === 'socios' ? 'socio' : this.kind === 'materiales' ? 'pieza' : 'préstamo';
  error = signal('');
  message = signal('');
  loading = signal(true);
  saving = signal(false);
  uploading = signal(false);
  articles = signal<Articulo[]>([]);
  tiposSocio = signal<CatalogoOpcion[]>([]);
  instrumentos = signal<CatalogoOpcion[]>([]);
  ubicaciones = signal<CatalogoOpcion[]>([]);
  materials = signal<Material[]>([]);
  socios = signal<Socio[]>([]);
  attachments = signal<Adjunto[]>([]);
  depositRate = signal(0);
  manualDeposit = false;
  ready = false;
  originalMaterials: number[] = [];
  temporadas = signal<TemporadaResumen[]>([]);
  /** Piezas añadidas o quitadas sin guardar (no lo detecta el formulario). */
  tocado = false;
  @ViewChild('seguimiento') seguimiento?: PrestamoHitos;
  fecha = fechaLarga;
  socio: Socio = {
    numeroSocio: 0,
    nombre: '',
    apellidos: '',
    email: '',
    direccion: '',
    tipoSocio: null,
    estado: 'activo',
    fechaAlta: today(),
    notas: '',
    fechaFirma: null,
    junta: false,
    asignaciones: [],
  };
  material: Material = {
    id: 0,
    identificador: '',
    articuloId: 0,
    grupoEdad: 'Adulto',
    talla: '',
    estado: 'disponible',
    ubicacion: '',
    notas: '',
    prestado: false,
  };
  prestamo: Prestamo = {
    id: 0,
    socioId: 0,
    temporadaId: null,
    fechaPrestamo: null,
    estado: 'reservado',
    fianzaImporte: null,
    fianzaPagada: false,
    fianzaDevuelta: false,
    justificanteFirmado: false,
    notas: '',
    lineas: [],
  };
  constructor() {
    if (this.kind === 'prestamos')
      inject(TemporadaService)
        .lista()
        .subscribe({
          next: (t) => {
            this.temporadas.set(t);
            // Uno nuevo es de la temporada desde la que se abre o, si no, de la actual.
            const pedida = Number(this.route.snapshot.queryParamMap.get('temporada'));
            if (!this.id)
              this.prestamo.temporadaId =
                (t.find((x) => x.id === pedida) ?? t.find((x) => x.actual))?.id ?? null;
          },
          error: (e) => this.fail(e),
        });
    forkJoin({
      articles: this.api.list<Articulo>('articulos'),
      materials: this.api.list<Material>('materiales'),
      socios: this.api.list<Socio>('socios'),
      config: this.api.config(),
      tiposSocio: this.api.list<CatalogoOpcion>('catalogos/tipos-socio'),
      instrumentos: this.api.list<CatalogoOpcion>('catalogos/instrumentos'),
      ubicaciones: this.api.list<CatalogoOpcion>('catalogos/ubicaciones'),
    }).subscribe({
      next: (d) => {
        this.articles.set(d.articles);
        this.tiposSocio.set(d.tiposSocio);
        this.instrumentos.set(d.instrumentos);
        this.ubicaciones.set(d.ubicaciones);
        this.materials.set(d.materials);
        this.socios.set(d.socios);
        this.depositRate.set(d.config.fianzaPorPieza);
        if (this.id)
          this.api.get<Socio | Material | Prestamo>(this.kind, this.id).subscribe({
            next: (r) => {
              if (this.kind === 'socios') this.socio = r as Socio;
              else if (this.kind === 'materiales') this.material = r as Material;
              else {
                this.prestamo = r as Prestamo;
                this.manualDeposit = true;
                this.originalMaterials = this.prestamo.lineas.map((l) => l.materialId);
              }
              this.ready = true;
              this.loading.set(false);
              this.loadAttachments();
            },
            error: (e) => this.fail(e),
          });
        else {
          this.ready = true;
          this.loading.set(false);
          if (this.kind === 'prestamos') this.addLine();
          // Un socio nuevo creado desde una temporada ya entra en ella.
          const anio = Number(this.route.snapshot.queryParamMap.get('anio'));
          if (this.kind === 'socios' && anio)
            this.socio.asignaciones.push({ temporada: anio, instrumento: '', desfase: null });
        }
      },
      error: (e) => this.fail(e),
    });
  }
  fail(e: { error?: { detail?: string } }) {
    this.error.set(e.error?.detail || 'No se pudo completar la operación');
    this.saving.set(false);
    this.loading.set(false);
  }
  addAssignment() {
    this.socio.asignaciones.push({
      temporada: new Date().getFullYear(),
      instrumento: '',
      desfase: null,
    });
  }
  permiteDesfase(nombre: string) {
    return this.instrumentos().some((i) => i.nombre === nombre && i.permiteDesfase);
  }
  addLine() {
    this.prestamo.lineas.push({ materialId: 0, fechaPrestamo: null, fechaDevolucion: null });
    this.tocado = true;
  }
  codigo(id: number) {
    return this.materials().find((m) => m.id === id)?.identificador;
  }
  titulo() {
    if (this.kind === 'prestamos' && this.id && this.ready) {
      const s = this.socios().find((x) => x.numeroSocio === this.prestamo.socioId);
      const quien = s ? `${s.nombre} ${s.apellidos || ''}`.trim() : this.prestamo.socioNombre;
      if (quien) return 'Préstamo de ' + quien;
    }
    return `${this.id ? 'Editar' : this.kind === 'materiales' ? 'Nueva' : 'Nuevo'} ${this.label}`;
  }
  hasSocio() {
    return this.socios().some((s) => s.numeroSocio === this.prestamo.socioId);
  }
  articleName(id: number) {
    return this.articles().find((a) => a.id === id)?.nombre || '';
  }
  unavailable(m: Material, index: number) {
    return (
      this.prestamo.lineas.some((l, i) => i !== index && l.materialId === m.id) ||
      (!this.originalMaterials.includes(m.id) &&
        (m.prestado || ['roto', 'descatalogado'].includes(m.estado)))
    );
  }
  suggested() {
    return this.prestamo.lineas.reduce((total, l) => {
      const m = this.materials().find((m) => m.id === l.materialId);
      return (
        total +
        (this.articles().find((a) => a.id === m?.articuloId)?.requiereFianza
          ? this.depositRate()
          : 0)
      );
    }, 0);
  }
  recalculate() {
    if (!this.manualDeposit) this.prestamo.fianzaImporte = this.suggested();
  }
  loanState() {
    const lines = this.prestamo.lineas;
    return lines.length && lines.every((l) => l.fechaDevolucion)
      ? 'devuelto'
      : lines.some((l) => l.fechaPrestamo && !l.fechaDevolucion)
        ? 'en curso'
        : 'reservado';
  }
  validSelection() {
    if (!this.ready) return false;
    return this.kind === 'materiales'
      ? this.material.articuloId > 0
      : this.kind === 'prestamos'
        ? this.prestamo.socioId > 0 &&
          !!this.prestamo.temporadaId &&
          this.prestamo.lineas.length > 0 &&
          this.prestamo.lineas.every((l) => l.materialId > 0)
        : true;
  }
  save(form: NgForm) {
    this.error.set('');
    this.message.set('');
    this.saving.set(true);
    this.socio.fechaFirma = this.socio.fechaFirma || null;
    const payload =
      this.kind === 'socios'
        ? this.socio
        : this.kind === 'materiales'
          ? this.material
          : this.prestamo;
    this.api.save<Socio | Material | Prestamo>(this.kind, this.id, payload).subscribe({
      next: (r) => {
        this.saving.set(false);
        form.control.markAsPristine();
        this.message.set('Cambios guardados');
        const newId =
          this.kind === 'socios' ? (r as Socio).numeroSocio : (r as Material | Prestamo).id;
        if (!this.id) {
          // El socio creado desde una temporada sigue volviendo a ella.
          const desde = this.route.snapshot.queryParamMap.get('temporada');
          this.router.navigate(
            [this.path, newId],
            this.kind === 'socios' && desde ? { queryParams: { temporada: desde } } : {},
          );
        } else if (this.kind === 'prestamos') {
          this.prestamo = r as Prestamo;
          this.tocado = false;
          this.seguimiento?.cargar();
          this.originalMaterials = this.prestamo.lineas.map((l) => l.materialId);
        } else if (this.kind === 'materiales') this.material = r as Material;
      },
      error: (e) => this.fail(e),
    });
  }
  remove() {
    if (
      this.id &&
      confirm(
        this.kind === 'socios'
          ? '¿Dar de baja y ocultar este socio? Su historial se conservará.'
          : `¿Eliminar este ${this.label}?`,
      )
    ) {
      this.saving.set(true);
      this.api.remove(this.kind, this.id).subscribe({
        next: () => this.router.navigateByUrl(this.listado()),
        error: (e) => this.fail(e),
      });
    }
  }
  loadAttachments() {
    if (this.id && this.kind !== 'materiales')
      this.api
        .attachments(this.kind, this.id)
        .subscribe({ next: (a) => this.attachments.set(a), error: (e) => this.fail(e) });
  }
  upload(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !this.id) return;
    this.uploading.set(true);
    this.error.set('');
    this.api.upload(this.kind, this.id, file).subscribe({
      next: () => {
        this.uploading.set(false);
        input.value = '';
        this.loadAttachments();
      },
      error: (e) => {
        this.uploading.set(false);
        input.value = '';
        this.fail(e);
      },
    });
  }
  deleteAttachment(a: Adjunto) {
    if (confirm(`¿Eliminar ${a.nombre}?`))
      this.api
        .remove('adjuntos', a.id)
        .subscribe({ next: () => this.loadAttachments(), error: (e) => this.fail(e) });
  }
}
