import { Component, OnInit, inject, signal } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { AuthService, Role, apiErrorMessage } from '../core/auth.service';

interface AppUser { id: number; username: string; role: Role; createdAt: string; }

@Component({
  imports: [FormsModule, SlicePipe],
  template: `
<header class="head">
  <div>
    <p>ADMINISTRACIÓN</p>
    <h1>Usuarios</h1>
    <span>Da acceso a los socios. Los administradores, además, gestionan canciones, estudio y usuarios.</span>
  </div>
</header>

<section class="section card users-new">
  <h2>Nuevo usuario</h2>
  <form (ngSubmit)="create()" class="users-form">
    <label>Usuario
      <input name="username" [(ngModel)]="username" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="nombre.apellido" required>
    </label>
    <label>Contraseña inicial
      <input name="password" type="text" [(ngModel)]="password" autocomplete="off" minlength="10" required>
      <small>Mínimo 10 caracteres. Pásasela por un canal privado y pídele que la cambie en «Mi cuenta».</small>
    </label>
    <label>Rol
      <select name="role" [(ngModel)]="role">
        <option value="SOCIO">Socio (solo consulta)</option>
        <option value="ADMIN">Administrador</option>
      </select>
    </label>
    <button class="primary-btn" [disabled]="busy()">Crear usuario</button>
  </form>
  <p class="users-gen"><button type="button" class="link-btn" (click)="generate()">Generar una contraseña aleatoria</button></p>
</section>

@if (error()) { <p class="save-error" role="alert">{{ error() }}</p> }
@if (notice()) { <p class="users-notice" role="status">{{ notice() }}</p> }

<section class="admin-list card users-list">
  <header><span>Usuario</span><span>Rol</span><span>Alta</span><span></span></header>
  @for (u of users(); track u.id) {
    <div class="users-row">
      <div><i>{{ u.username.charAt(0).toUpperCase() }}</i><span><b>{{ u.username }}</b>@if (u.username === me()) {<small>Tú</small>}</span></div>
      <span>
        <select [ngModel]="u.role" (ngModelChange)="changeRole(u, $event)" [disabled]="u.username === me() || busy()" [attr.aria-label]="'Rol de ' + u.username">
          <option value="SOCIO">Socio</option>
          <option value="ADMIN">Administrador</option>
        </select>
      </span>
      <span class="users-date">{{ u.createdAt ? (u.createdAt | slice:0:10) : '' }}</span>
      <span class="row-end">
        @if (confirmId() === u.id) {
          <button type="button" class="danger-link" (click)="remove(u)" [disabled]="busy()">Dar de baja</button>
          <button type="button" class="link-btn" (click)="confirmId.set(null)">No</button>
        } @else {
          <button type="button" class="link-btn" (click)="resetPassword(u)" [disabled]="busy()">Nueva contraseña</button>
          @if (u.username !== me()) {
            <button type="button" class="row-del" title="Dar de baja" [attr.aria-label]="'Dar de baja a ' + u.username" (click)="confirmId.set(u.id)">
              <svg viewBox="0 0 24 24" width="14" height="14"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>
            </button>
          }
        }
      </span>
    </div>
  }
</section>
  `,
  styles: [`
    .users-new { margin-bottom: 20px; }
    .users-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 16px; align-items: end; }
    .users-form button { justify-self: start; }
    .users-gen { margin: 12px 0 0; }
    .users-notice { padding: 12px 16px; border-radius: 12px; background: #fff8dc; font-size: 14px; overflow-wrap: anywhere; }
    .save-error { font-size: 14px; }
    .users-list > header, .users-row {
      display: grid; grid-template-columns: minmax(0, 2fr) minmax(130px, 1fr) 100px minmax(190px, auto);
      align-items: center; gap: 18px; padding: 18px 22px;
    }
    .users-row { border-top: 1px solid var(--border); font-size: 13px; }
    .users-row > div { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .users-row > div > span { min-width: 0; overflow-wrap: anywhere; }
    .users-date { color: var(--muted); font-size: 13px; }
    .users-list select { width: 100%; min-height: 40px; }
    @media (max-width: 720px) {
      .users-list > header { display: none; }
      .users-row { grid-template-columns: minmax(0, 1fr) minmax(130px, auto); gap: 10px 14px; padding: 16px; }
      .users-date { display: none; }
      .users-row .row-end { grid-column: 1 / -1; justify-content: flex-start; flex-wrap: wrap; }
    }
  `],
})
export class UsuariosAdmin implements OnInit {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private base = `${environment.apiBaseUrl}/api/v1/users`;

  users = signal<AppUser[]>([]);
  busy = signal(false);
  error = signal('');
  notice = signal('');
  confirmId = signal<number | null>(null);
  me = () => this.auth.user()?.username;

  username = '';
  password = '';
  role: Role = 'SOCIO';

  ngOnInit() { this.load(); }

  load() {
    this.http.get<AppUser[]>(this.base).subscribe({
      next: rows => this.users.set(rows),
      error: err => this.error.set(apiErrorMessage(err, 'No se han podido cargar los usuarios.')),
    });
  }

  generate() { this.password = randomPassword(); }

  create() {
    this.run(this.http.post<AppUser>(this.base, { username: this.username, password: this.password, role: this.role }), created => {
      this.notice.set(`Usuario «${created.username}» creado. Contraseña inicial: ${this.password}`);
      this.username = '';
      this.password = '';
      this.role = 'SOCIO';
    });
  }

  changeRole(u: AppUser, role: Role) {
    this.run(this.http.put<AppUser>(`${this.base}/${u.id}`, { role }), () => this.notice.set(`Rol de «${u.username}» actualizado.`));
  }

  resetPassword(u: AppUser) {
    const password = randomPassword();
    this.run(this.http.put<AppUser>(`${this.base}/${u.id}`, { password }),
      () => this.notice.set(`Nueva contraseña de «${u.username}»: ${password}`));
  }

  remove(u: AppUser) {
    this.run(this.http.delete<void>(`${this.base}/${u.id}`), () => {
      this.confirmId.set(null);
      this.notice.set(`«${u.username}» ya no tiene acceso.`);
    });
  }

  private run<T>(request: import('rxjs').Observable<T>, done: (result: T) => void) {
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    request.subscribe({
      next: result => { this.busy.set(false); done(result); this.load(); },
      error: err => { this.busy.set(false); this.error.set(apiErrorMessage(err)); this.load(); },
    });
  }
}

/** 16 caracteres sin los que se confunden al dictarlos (0/O, 1/l/I). */
function randomPassword(length = 16) {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, b => chars[b % chars.length]).join('');
}
