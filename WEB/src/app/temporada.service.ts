import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';
import { environment } from '../environments/environment';

export interface TemporadaResumen {
  id: number;
  anio: number;
  fechaInicio: string;
  fechaFin: string;
  socios: number;
  actual: boolean;
}
export interface Temporada {
  id: number;
  anio: number;
  fechaInicio: string;
  fechaFin: string;
  actual: boolean;
  dias: string[];
  canciones: number[];
}
export interface TemporadaPeticion {
  anio: number;
  fechaInicio: string;
  fechaFin: string;
  dias: string[];
  canciones: number[];
}
/** Nota de una temporada: algo a tener en cuenta para las próximas. */
export interface NotaTemporada {
  id: number;
  temporadaId: number;
  texto: string;
  registradoPor: string | null;
  registradoEn: string;
  editadoEn: string | null;
}
export interface MatrizFila {
  id: number;
  nombre: string;
  detalle: string | null;
}
export interface Matriz {
  temporada: Temporada;
  dias: string[];
  filas: MatrizFila[];
  marcas: { id: number; fecha: string }[];
}
export type TipoMatriz = 'asistencia' | 'canciones';

/** Temporadas y matrices de ensayos. «actual» vale como id en las lecturas. */
@Injectable({ providedIn: 'root' })
export class TemporadaService {
  private http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/api/v1/temporadas`;

  /** Id de la temporada en curso, cuando ya se ha consultado. */
  readonly actualId = signal<number | null>(null);

  notas(temporadaId: number) {
    return this.http.get<NotaTemporada[]>(`${this.base}/${temporadaId}/notas`);
  }
  crearNota(temporadaId: number, texto: string) {
    return this.http.post<NotaTemporada>(`${this.base}/${temporadaId}/notas`, { texto });
  }
  editarNota(id: number, texto: string) {
    return this.http.put<NotaTemporada>(`${environment.apiBaseUrl}/api/v1/notas/${id}`, { texto });
  }
  borrarNota(id: number) {
    return this.http.delete<void>(`${environment.apiBaseUrl}/api/v1/notas/${id}`);
  }

  lista() {
    return this.http.get<TemporadaResumen[]>(this.base);
  }
  detalle(id: number | 'actual') {
    return this.http
      .get<Temporada>(`${this.base}/${id}`)
      .pipe(tap((t) => t.actual && this.actualId.set(t.id)));
  }
  guardar(id: number | null, body: TemporadaPeticion) {
    return id
      ? this.http.put<Temporada>(`${this.base}/${id}`, body)
      : this.http.post<Temporada>(this.base, body);
  }
  borrar(id: number) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
  matriz(id: number | 'actual', tipo: TipoMatriz) {
    return this.http.get<Matriz>(`${this.base}/${id}/${tipo}`);
  }
  marcar(id: number, tipo: TipoMatriz, fila: number, fecha: string, marcada: boolean) {
    return this.http.put<void>(`${this.base}/${id}/${tipo}`, { id: fila, fecha, marcada });
  }
}

const formato = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
/** «14 feb 2026» a partir de «2026-02-14». */
export const fechaLarga = (iso: string) => formato.format(new Date(iso + 'T00:00:00'));
