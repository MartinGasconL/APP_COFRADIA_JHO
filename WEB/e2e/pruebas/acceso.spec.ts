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
  // En el móvil, la barra inferior solo le ofrece el repertorio
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole('group', { name: 'Accesos principales' }).getByRole('link'),
  ).toHaveText(['Repertorio']);
  await page.setViewportSize({ width: 1440, height: 900 });
  // Pie del menú: la versión desplegada de la API, sin los textos anteriores
  await expect(page.locator('.sidebar-footer')).toHaveText('API v0.2.0');
  await expect(page.getByText('NUESTRO COMPÁS')).toHaveCount(0);
  // Cabecera del menú: solo el logo (sin «Cofradía / Repertorio») y sin el lema
  await expect(page.locator('aside header')).toHaveText(/^\s*×\s*$/);
  await expect(page.locator('aside header img')).toHaveAttribute('src', 'logo.png');
  await expect(page.getByText('TRADICIÓN · RITMO · UNIÓN')).toHaveCount(0);
  await expect(page.locator('link[rel="icon"][href="favicon.ico"]')).toHaveCount(1);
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

test('usuarios: formulario alineado y nueva contraseña elegida por el administrador @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockRepertorio(page);
  let enviada: unknown = null;
  await page.route('**/api/v1/users**', async (route) => {
    if (route.request().method() === 'PUT') {
      enviada = route.request().postDataJSON();
      return route.fulfill({
        json: { id: 2, username: 'rebeca', role: 'ADMIN', createdAt: '2026-12-13T10:00:00Z' },
      });
    }
    return route.fulfill({
      json: [
        { id: 1, username: 'admin', role: 'ADMIN', createdAt: '2026-12-13T10:00:00Z' },
        { id: 2, username: 'rebeca', role: 'ADMIN', createdAt: '2026-12-13T10:00:00Z' },
      ],
    });
  });
  await page.goto('/administracion/usuarios');
  const form = page.locator('.users-form');
  const ys = [];
  for (const sel of ['input[name=username]', 'input[name=password]', 'select[name=role]']) {
    ys.push((await form.locator(sel).boundingBox())!.y);
  }
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1);

  await page.getByRole('button', { name: 'Nueva contraseña' }).nth(1).click();
  const ventana = page.getByRole('dialog', { name: 'Nueva contraseña para rebeca' });
  await expect(ventana).toBeVisible();
  await ventana.getByLabel('Contraseña nueva').fill('Elegida-por-mi-1');
  await ventana.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(ventana).toBeHidden();
  await expect(page.getByRole('status')).toHaveText('Contraseña de «rebeca» cambiada.');
  expect(enviada).toEqual({ password: 'Elegida-por-mi-1' });
});
