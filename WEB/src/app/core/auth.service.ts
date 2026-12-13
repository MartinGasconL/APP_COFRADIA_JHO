import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, firstValueFrom, map, of, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export type Role = 'ADMIN' | 'SOCIO';
export interface SessionUser { username: string; role: Role; }

/**
 * Sesión del usuario. La API la guarda en una cookie HttpOnly: aquí solo se conoce quién es, nunca
 * la credencial. Las peticiones que modifican datos llevan el token CSRF (cabecera X-XSRF-TOKEN),
 * que Angular añade solo a partir de la cookie XSRF-TOKEN.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/api/v1/auth`;

  readonly user = signal<SessionUser | null>(null);
  readonly isAdmin = computed(() => this.user()?.role === 'ADMIN');

  /** Al arrancar la aplicación: recupera la sesión si la cookie sigue siendo válida. */
  restore(): Promise<void> {
    return firstValueFrom(
      this.http.get<SessionUser>(`${this.base}/me`).pipe(
        tap(user => this.user.set(user)),
        map(() => undefined),
        catchError(() => { this.user.set(null); return of(undefined); }),
      ),
    );
  }

  login(username: string, password: string): Observable<SessionUser> {
    return this.http.post<SessionUser>(`${this.base}/login`, { username, password }).pipe(
      tap(user => this.user.set(user)),
    );
  }

  logout(): Observable<void> {
    return this.http.post<void>(`${this.base}/logout`, null).pipe(
      catchError(() => of(undefined)),
      tap(() => this.user.set(null)),
    );
  }

  changePassword(currentPassword: string, newPassword: string) {
    return this.http.put<void>(`${this.base}/password`, { currentPassword, newPassword });
  }

  /** La sesión caducó en el servidor (respuesta 401 a cualquier petición). */
  expired() { this.user.set(null); }
}

/** Mensaje legible de un error de la API (ProblemDetail.detail) o de red. */
export function apiErrorMessage(err: unknown, fallback = 'No se ha podido completar la operación.'): string {
  const e = err as HttpErrorResponse;
  if (e?.status === 0) return 'No hay conexión con el servidor.';
  return e?.error?.detail || e?.error?.message || fallback;
}
