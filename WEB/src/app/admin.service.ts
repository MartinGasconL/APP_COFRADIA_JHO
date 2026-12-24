import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';

export interface Asignacion {
  temporada: number;
  instrumento: string;
  desfase: string | null;
}
export interface CatalogoOpcion {
  id: number;
  categoria: string;
  nombre: string;
  permiteDesfase: boolean;
}
export interface Socio {
  numeroSocio: number;
  nombre: string;
  apellidos: string;
  email: string;
  direccion: string;
  tipoSocio: string | null;
  estado: string;
  fechaAlta: string;
  notas: string;
  fechaFirma: string | null;
  /** Miembro de la junta: sale arriba al elegir socio. */
  junta: boolean;
  asignaciones: Asignacion[];
}
export type GrupoEdad = 'Adulto' | 'Infantil' | 'Cadete';
/** «prestado» no se guarda: sale de los préstamos en curso. */
export type EstadoArticulo = 'disponible' | 'roto' | 'descatalogado';
export const GRUPOS: GrupoEdad[] = ['Adulto', 'Infantil', 'Cadete'];
export const ESTADOS_ARTICULO: EstadoArticulo[] = ['disponible', 'roto', 'descatalogado'];
export interface Articulo {
  id: number;
  nombre: string;
  prefijo: string;
  requiereFianza: boolean;
  grupoEdad: GrupoEdad | null;
  estado: EstadoArticulo;
  /** true: cada unidad lleva su código (TA1…); false: se lleva por cantidad. */
  conCodigo: boolean;
}
export interface Material {
  id: number;
  identificador: string;
  articuloId: number;
  grupoEdad: string;
  talla: string;
  estado: string;
  ubicacion: string;
  notas: string;
  prestado: boolean;
}
export interface Linea {
  materialId: number;
  fechaPrestamo: string | null;
  fechaDevolucion: string | null;
}
export interface Prestamo {
  id: number;
  socioId: number;
  socioNombre?: string;
  /** Temporada para la que se presta. */
  temporadaId: number | null;
  /** La de la primera entrega. */
  fechaPrestamo: string | null;
  estado: string;
  fianzaImporte: number | null;
  fianzaPagada: boolean;
  fianzaDevuelta: boolean;
  justificanteFirmado: boolean;
  notas: string;
  lineas: Linea[];
}
export type TipoHito = 'ENTREGA' | 'FIANZA_PAGADA' | 'DEVOLUCION' | 'FIANZA_DEVUELTA';
/** Paso de un préstamo. fecha = null solo en los anteriores a este registro. */
export interface Hito {
  id: number;
  tipo: TipoHito;
  fecha: string | null;
  texto: string | null;
  importe: number | null;
  registradoPor: string | null;
  piezas: { id: number; identificador: string }[];
  fotos: Adjunto[];
}
export interface HitoNuevo {
  tipo: TipoHito;
  fecha: string;
  texto: string | null;
  importe: number | null;
  piezas: number[];
}
export interface Adjunto {
  id: number;
  nombre: string;
  tipo: string;
}
export type TipoMovimiento = 'COMPRA' | 'DONACION' | 'VENTA' | 'BAJA' | 'TRASLADO';
export type TipoEvento = TipoMovimiento | 'PRESTAMO' | 'DEVOLUCION' | 'ALTA' | 'CAMBIO';
/** Existencias de un artículo en una ubicación (null = sin ubicación). */
export interface RepartoUbicacion {
  ubicacion: string | null;
  cantidad: number;
}
export interface ArticuloResumen {
  id: number;
  nombre: string;
  prefijo: string;
  requiereFianza: boolean;
  conCodigo: boolean;
  grupoEdad: GrupoEdad | null;
  estado: EstadoArticulo;
  /** Reparto de las existencias; vacío en los que llevan código. */
  ubicaciones: RepartoUbicacion[];
  existencias: number;
  piezas: number;
  piezasPrestadas: number;
  ultimoMovimiento: string | null;
}
export interface EventoInventario {
  fecha: string;
  tipo: TipoEvento;
  cantidad: number;
  importeUnitario: number | null;
  importeTotal: number | null;
  contraparte: string | null;
  pieza: string | null;
  prestamoId: number | null;
  notas: string | null;
  movimientoId: number | null;
  registradoPor: string | null;
  ubicacion?: string | null;
  ubicacionDestino?: string | null;
}
/** Paso de una unidad por una ubicación; hasta = null si sigue ahí, ubicacion = null si se quitó. */
export interface TramoUbicacion {
  ubicacion: string | null;
  desde: string;
  hasta: string | null;
  registradoPor: string | null;
}
export interface HistorialInventario {
  articulo: ArticuloResumen;
  totalCompras: number;
  totalVentas: number;
  eventos: EventoInventario[];
}
export interface HistorialUnidad {
  unidad: Material;
  articulo: string;
  eventos: EventoInventario[];
  ubicaciones: TramoUbicacion[];
}
export interface MovimientoNuevo {
  tipo: TipoMovimiento;
  fecha: string;
  cantidad: number;
  importeUnitario: number | null;
  socioId: number | null;
  contraparte: string | null;
  notas: string | null;
  /** A dónde entra o de dónde sale; ubicacionDestino solo en los traslados. */
  ubicacion: string | null;
  ubicacionDestino?: string | null;
}
export type Kind = 'socios' | 'materiales' | 'prestamos';
export const paths: Record<Kind, string> = {
  socios: '/administracion/socios',
  materiales: '/administracion/material/inventario',
  prestamos: '/administracion/material/prestamos',
};
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

@Injectable({ providedIn: 'root' })
export class AdminService {
  private http = inject(HttpClient);
  readonly base = `${environment.apiBaseUrl}/api/v1`;
  list<T>(kind: string) {
    return this.http.get<T[]>(`${this.base}/${kind}`);
  }
  get<T>(kind: string, id: number) {
    return this.http.get<T>(`${this.base}/${kind}/${id}`);
  }
  save<T>(kind: string, id: number | null, data: unknown) {
    return id
      ? this.http.put<T>(`${this.base}/${kind}/${id}`, data)
      : this.http.post<T>(`${this.base}/${kind}`, data);
  }
  remove(kind: string, id: number) {
    return this.http.delete<void>(`${this.base}/${kind}/${id}`);
  }
  /** Mete al socio en la temporada (o cambia su instrumento en ella) sin tocar el resto de su ficha. */
  asignarTemporada(socio: number, temporada: number, data: Omit<Asignacion, 'temporada'>) {
    return this.http.put<Socio>(`${this.base}/socios/${socio}/temporadas/${temporada}`, data);
  }
  quitarTemporada(socio: number, temporada: number) {
    return this.http.delete<void>(`${this.base}/socios/${socio}/temporadas/${temporada}`);
  }
  inventario() {
    return this.http.get<ArticuloResumen[]>(`${this.base}/inventario/articulos`);
  }
  historial(articuloId: number) {
    return this.http.get<HistorialInventario>(`${this.base}/inventario/articulos/${articuloId}`);
  }
  unidad(id: number) {
    return this.http.get<HistorialUnidad>(`${this.base}/inventario/unidades/${id}`);
  }
  registrarMovimiento(articuloId: number, data: MovimientoNuevo) {
    return this.http.post<EventoInventario>(
      `${this.base}/inventario/articulos/${articuloId}/movimientos`,
      data,
    );
  }
  borrarMovimiento(id: number) {
    return this.http.delete<void>(`${this.base}/inventario/movimientos/${id}`);
  }
  config() {
    return this.http.get<{ fianzaPorPieza: number }>(`${this.base}/administracion/config`);
  }
  attachments(kind: Kind, id: number) {
    return this.http.get<Adjunto[]>(`${this.base}/${kind}/${id}/adjuntos`);
  }
  upload(kind: Kind, id: number, file: File) {
    const data = new FormData();
    data.append('file', file);
    return this.http.post<Adjunto>(`${this.base}/${kind}/${id}/adjuntos`, data);
  }
  hitos(prestamoId: number) {
    return this.http.get<Hito[]>(`${this.base}/prestamos/${prestamoId}/hitos`);
  }
  /** Datos y fotos van juntos: o se guarda todo o nada. */
  registrarHito(prestamoId: number, datos: HitoNuevo, fotos: File[]) {
    const form = new FormData();
    form.append('datos', new Blob([JSON.stringify(datos)], { type: 'application/json' }));
    fotos.forEach((f) => form.append('fotos', f));
    return this.http.post<Hito>(`${this.base}/prestamos/${prestamoId}/hitos`, form);
  }
  deshacerHito(prestamoId: number, hito: number) {
    return this.http.delete<void>(`${this.base}/prestamos/${prestamoId}/hitos/${hito}`);
  }
  /** Fotos de un artículo del inventario (las comparten todas sus unidades). */
  fotos(articuloId: number) {
    return this.http.get<Adjunto[]>(`${this.base}/articulos/${articuloId}/adjuntos`);
  }
  subirFoto(articuloId: number, file: File) {
    const data = new FormData();
    data.append('file', file);
    return this.http.post<Adjunto>(`${this.base}/articulos/${articuloId}/adjuntos`, data);
  }
}
