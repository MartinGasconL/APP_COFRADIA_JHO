import { test, expect } from '@playwright/test';
import { mockRepertorio } from '../fixtures/repertorio';

test('navegación inferior móvil y transición a escritorio @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockRepertorio(page);
  await page.goto('/repertorio');
  const dock = page.getByRole('group', { name: 'Accesos principales' });
  await expect(dock).toBeVisible();
  await expect(dock.getByRole('link')).toHaveText(['Temporada actual', 'Inventario', 'Préstamos']);
  await dock.getByRole('link', { name: 'Inventario' }).click();
  await expect(page).toHaveURL(/\/administracion\/material\/inventario$/);
  // Los préstamos son de una temporada: lleva a los de la actual
  await expect(dock.getByRole('link', { name: 'Préstamos' })).toHaveAttribute(
    'href',
    '/administracion/temporadas/actual/prestamos',
  );
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await expect(dock).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(dock).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(dock).toBeHidden();
  await expect(page.getByRole('navigation')).toBeVisible();
});

test('superficies legibles con transparencia reducida @interfaz', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }],
  });
  await mockRepertorio(page);
  await page.goto('/repertorio');
  const panel = page.getByRole('region', { name: 'Filtrar repertorio' });
  await expect(panel).toBeVisible();
  await expect(panel).toHaveCSS('backdrop-filter', 'none');
  await expect(panel).toHaveCSS('background-color', 'rgb(255, 253, 248)');
  await page.getByRole('searchbox', { name: 'Buscar canción' }).fill('no existe');
  await expect(
    page.getByRole('heading', { name: 'No hay canciones con estos filtros' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Ver todo el repertorio' }).click();
  await expect(page.locator('.songs > a')).toHaveCount(3);
});

test('acceso de escritorio con la nueva composición @interfaz', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expect(page.getByRole('heading', { name: 'Tambores y bombos', level: 1 })).toBeVisible();
  await expect(page.getByText('Jesús en el Huerto de los Olivos')).toBeVisible();
  await expect(page).toHaveTitle('Tambores y bombos · Jesús en el Huerto de los Olivos');
  await expect(page.getByText('Inicia sesión para acceder a tu espacio.')).toHaveCount(0);
  const tarjeta = (await page.locator('main section').boundingBox())!;
  const logo = (await page.locator('.login-logo').boundingBox())!;
  const titulo = (await page.getByRole('heading', { name: 'Tambores y bombos' }).boundingBox())!;
  const cabecera = (await page.locator('main section header > div').boundingBox())!;
  const centro = (logo.x + cabecera.x + cabecera.width) / 2;
  expect(Math.abs(tarjeta.x + tarjeta.width / 2 - centro)).toBeLessThan(2);
  expect(titulo.x).toBeGreaterThan(logo.x + logo.width);
  const password = page.getByLabel('Contraseña', { exact: true });
  await password.fill('secreta');
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Mostrar contraseña' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ocultar contraseña' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('login-1440.png'), fullPage: true });
});
