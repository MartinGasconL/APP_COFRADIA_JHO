import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService, apiErrorMessage } from '../core/auth.service';

@Component({
  imports: [FormsModule],
  template: `
<header class="head">
  <div>
    <p>MI CUENTA</p>
    <h1>{{ auth.user()?.username }}</h1>
    <span>{{ auth.isAdmin() ? 'Administrador: gestionas canciones, estudio y usuarios.' : 'Socio: consultas y escuchas el repertorio.' }}</span>
  </div>
</header>

<section class="section card account-card">
  <h2>Cambiar contraseña</h2>
  <p class="section-help">Usa al menos 10 caracteres. Una frase de varias palabras es fácil de recordar y difícil de adivinar.</p>
  <form (ngSubmit)="save()" class="account-form">
    <label>Contraseña actual
      <input type="password" name="current" [(ngModel)]="current" autocomplete="current-password" required>
    </label>
    <label>Contraseña nueva
      <input type="password" name="next" [(ngModel)]="next" autocomplete="new-password" minlength="10" required>
    </label>
    <label>Repite la contraseña nueva
      <input type="password" name="repeat" [(ngModel)]="repeat" autocomplete="new-password" required>
    </label>
    @if (error()) { <small class="save-error" role="alert">{{ error() }}</small> }
    @if (done()) { <small class="save-ok" role="status">Contraseña cambiada.</small> }
    <button class="primary-btn" [disabled]="busy()">{{ busy() ? 'Guardando…' : 'Cambiar contraseña' }}</button>
  </form>
</section>
  `,
  styles: [`
    .account-card { max-width: 560px; }
    .account-form { display: grid; gap: 16px; }
    .account-form button { justify-self: start; }
    .save-ok { color: #166534; font-size: 13px; }
    .save-error { font-size: 13px; }
  `],
})
export class Cuenta {
  auth = inject(AuthService);
  current = '';
  next = '';
  repeat = '';
  busy = signal(false);
  error = signal('');
  done = signal(false);

  save() {
    this.done.set(false);
    if (this.next.length < 10) return this.error.set('La contraseña nueva debe tener al menos 10 caracteres.');
    if (this.next !== this.repeat) return this.error.set('Las dos contraseñas nuevas no coinciden.');
    this.busy.set(true);
    this.error.set('');
    this.auth.changePassword(this.current, this.next).subscribe({
      next: () => {
        this.busy.set(false);
        this.done.set(true);
        this.current = this.next = this.repeat = '';
      },
      error: err => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err, 'No se ha podido cambiar la contraseña.'));
      },
    });
  }
}
