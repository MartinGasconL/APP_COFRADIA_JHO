import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService, apiErrorMessage } from '../core/auth.service';

@Component({
  imports: [FormsModule],
  template: `<main>
    <section>
      <header>
        <img class="login-logo" src="logo.png" alt="" aria-hidden="true" />
        <div>
          <h1>Tambores y bombos</h1>
          <p>Jesús en el Huerto de los Olivos</p>
        </div>
      </header>
      @if (expired) {
        <small class="login-note" role="status">Tu sesión ha caducado. Vuelve a entrar.</small>
      }
      <form (ngSubmit)="enter()">
        <label
          >Usuario<input
            [(ngModel)]="username"
            name="username"
            required
            autocomplete="username"
            autocapitalize="none"
            spellcheck="false"
            autofocus /></label
        ><label
          >Contraseña
          <span class="login-password">
            <input
              [(ngModel)]="password"
              name="password"
              [type]="showPassword() ? 'text' : 'password'"
              required
              autocomplete="current-password"
            />
            <button
              type="button"
              class="login-eye"
              [attr.aria-label]="showPassword() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
              [attr.aria-pressed]="showPassword()"
              (click)="showPassword.set(!showPassword())"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                @if (showPassword()) {
                  <path d="M4 4l16 16" />
                }
              </svg>
            </button> </span
        ></label>
        @if (error()) {
          <small role="alert">{{ error() }}</small>
        }
        <button class="login-submit" [disabled]="busy()">
          {{ busy() ? 'Entrando…' : 'Entrar' }}
        </button>
      </form>
      <em>¿No tienes acceso? Pídeselo a la junta de la cofradía.</em>
    </section>
  </main>`,
  styleUrl: './login.scss',
})
export class Login {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  username = '';
  password = '';
  error = signal('');
  busy = signal(false);
  showPassword = signal(false);
  readonly expired = this.route.snapshot.queryParamMap.has('caducada');

  enter() {
    if (!this.username.trim() || !this.password) {
      this.error.set('Escribe tu usuario y tu contraseña.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.username, this.password).subscribe({
      next: () => {
        this.busy.set(false);
        const back = this.route.snapshot.queryParamMap.get('volver');
        // Solo rutas internas: nunca redirigir a otra web a partir de un parámetro.
        this.router.navigateByUrl(
          back && back.startsWith('/') && !back.startsWith('//') ? back : '/',
        );
      },
      error: (err: HttpErrorResponse) => {
        this.busy.set(false);
        this.password = '';
        this.error.set(
          err.status === 401
            ? 'Usuario o contraseña incorrectos.'
            : apiErrorMessage(err, 'No se ha podido iniciar sesión.'),
        );
      },
    });
  }
}
