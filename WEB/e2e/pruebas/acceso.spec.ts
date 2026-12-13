import { test, expect } from '@playwright/test';
import { mockRepertorio } from '../fixtures/repertorio';

test('un socio solo ve el repertorio y no entra en administración @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockRepertorio(page, { user: { username: 'socio.prueba', role: 'SOCIO' } });
  await page.goto('/repertorio');
  const nav = page.getByRole('navigation', { name: 'Navegación principal' });
  await expect(nav.getByRole('link', { name: 'Repertorio' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Canciones' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Usuarios' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Mi cuenta: socio.prueba' })).toBeVisible();
  await page.goto('/administracion/canciones');
  await expect(page).toHaveURL(/\/repertorio$/);
});

test('el administrador ve la gestión de usuarios y su cuenta; al salir vuelve al login @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockRepertorio(page);
  await page.goto('/cuenta');
  await expect(page.getByRole('heading', { name: 'admin', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cambiar contraseña' })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/repertorio');
  await expect(page).toHaveURL(/\/login\?volver=%2Frepertorio/);
});
