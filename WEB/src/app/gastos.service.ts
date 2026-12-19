import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';
import { Adjunto } from './admin.service';

export type TipoApunte = 'GASTO' | 'ABONO';
export type FormaPago = 'EFECTIVO' | 'TRANSFERENCIA';
/** Adelantado: alguien lo pagó de su bolsillo. Pendiente de cargo: el comercio lo cobrará de la cuenta. */
export type EstadoGasto = 'ADELANTADO' | 'PAGADO' | 'PENDIENTE_PAGO' | 'PENDIENTE_CARGO';
export const ESTADOS_GASTO: { valor: EstadoGasto; nombre: string }[] = [
  { valor: 'PAGADO', nombre: 'Pagado' },
  { valor: 'ADELANTADO', nombre: 'Adelantado' },
  { valor: 'PENDIENTE_PAGO', nombre: 'Pendiente de pago' },
  { valor: 'PENDIENTE_CARGO', nombre: 'Pendiente de cargo' },
];
export interface ApunteNuevo {
  tipo: TipoApunte;
  fecha: string;
  titulo: string;
  descripcion: string | null;
  /** Siempre positivo; el signo lo da el tipo. */
  importe: number | null;
  formaPago: FormaPago;
  /** A quién se paga o de quién se recibe: solo uno de los tres. */
  socioId: number | null;
  comercio: string | null;
  contraparte: string | null;
  /** Solo en los gastos: los abonos siempre están pagados. */
  estado: EstadoGasto;
  /** Quién hizo el gasto: un socio o un nombre escrito (como mucho uno). */
  hechoPorSocioId: number | null;
  hechoPor: string | null;
}
export interface Apunte extends ApunteNuevo {
  id: number;
  importe: number;
  socioNombre: string | null;
  hechoPorNombre: string | null;
  registradoPor: string | null;
  adjuntos: Adjunto[];
}

/** Gastos y abonos de una temporada y sus justificantes (fotos y PDF). */
@Injectable({ providedIn: 'root' })
export class GastosService {
  private http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/api/v1`;

  lista(temporadaId: number) {
    return this.http.get<Apunte[]>(`${this.base}/temporadas/${temporadaId}/apuntes`);
  }
  guardar(temporadaId: number, id: number | null, body: ApunteNuevo) {
    return id
      ? this.http.put<Apunte>(`${this.base}/apuntes/${id}`, body)
      : this.http.post<Apunte>(`${this.base}/temporadas/${temporadaId}/apuntes`, body);
  }
  borrar(id: number) {
    return this.http.delete<void>(`${this.base}/apuntes/${id}`);
  }
  subir(id: number, file: File) {
    const data = new FormData();
    data.append('file', file);
    return this.http.post<Adjunto>(`${this.base}/apuntes/${id}/adjuntos`, data);
  }
  quitarAdjunto(id: number) {
    return this.http.delete<void>(`${this.base}/adjuntos/${id}`);
  }
  /** Abre la foto o el PDF en el navegador. */
  ver = (a: Adjunto) => `${this.base}/adjuntos/${a.id}?ver=true`;
}
