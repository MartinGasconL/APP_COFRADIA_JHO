import { test, expect, Page } from '@playwright/test';
import { mockRepertorio } from '../fixtures/repertorio';

const t2027 = {
  id: 2,
  anio: 2027,
  fechaInicio: '2026-09-01',
  fechaFin: '2027-04-30',
  actual: true,
  dias: ['2026-09-05', '2026-09-12'],
  canciones: [1],
};
const t2026 = {
  id: 1,
  anio: 2026,
  fechaInicio: '2025-09-01',
  fechaFin: '2026-04-30',
  actual: false,
  dias: ['2025-09-06'],
  canciones: [],
};

async function mockTemporadas(page: Page) {
  await mockRepertorio(page);
  const marcas = [{ id: 10, fecha: '2026-09-05' }];
  const puestas: unknown[] = [];
  await page.route('**/api/v1/temporadas**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/.*\/api\/v1\/temporadas/, '');
    const method = route.request().method();
    if (path === '' && method === 'GET') {
      return route.fulfill({
        json: [
          {
            id: 2,
            anio: 2027,
            fechaInicio: '2026-09-01',
            fechaFin: '2027-04-30',
            socios: 6,
            actual: true,
          },
          {
            id: 1,
            anio: 2026,
            fechaInicio: '2025-09-01',
            fechaFin: '2026-04-30',
            socios: 4,
            actual: false,
          },
        ],
      });
    }
    if (/^\/(actual|2)\/asistencia$/.test(path) && method === 'GET') {
      return route.fulfill({
        json: {
          temporada: t2027,
          dias: t2027.dias,
          marcas,
          filas: [
            { id: 10, nombre: 'María Isabel Ruiz', detalle: 'Bombo A' },
            { id: 11, nombre: 'Jaime Lorente', detalle: 'Tambor' },
          ],
        },
      });
    }
    if (path === '/2/asistencia' && method === 'PUT') {
      puestas.push(route.request().postDataJSON());
      return route.fulfill({ status: 204, body: '' });
    }
    if (/^\/(actual|2)$/.test(path) && method === 'GET') return route.fulfill({ json: t2027 });
    if (path === '/1' && method === 'GET') return route.fulfill({ json: t2026 });
    if (path === '/1' && method === 'PUT') {
      const b = route.request().postDataJSON();
      return route.fulfill({ json: { ...t2026, ...b, id: 1 } });
    }
    return route.fulfill({ status: 404, json: { detail: 'No encontrado' } });
  });
  for (const recurso of ['prestamos', 'socios', 'articulos']) {
    await page.route(`**/api/v1/${recurso}`, (r) => r.fulfill({ json: [] }));
  }
  return puestas;
}

test('menú: Inventario, Préstamos y Temporadas sin submenús; Usuarios en Configuración @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockTemporadas(page);
  await page.goto('/repertorio');
  const nav = page.getByRole('navigation', { name: 'Navegación principal' });
  for (const nombre of ['Inventario', 'Préstamos', 'Temporadas', 'Catálogo', 'Usuarios']) {
    await expect(nav.getByRole('link', { name: nombre, exact: true })).toBeVisible();
  }
  for (const nombre of ['Socios', 'Histórico', 'Asistencia']) {
    await expect(nav.getByRole('link', { name: nombre, exact: true })).toHaveCount(0);
  }
  await expect(nav.getByText('Temporada actual')).toHaveCount(0);
  const orden = await nav.locator('p.nav-label, a').allTextContents();
  expect(orden.findIndex((t) => t.includes('Usuarios'))).toBeGreaterThan(
    orden.findIndex((t) => t.includes('Configuración')),
  );
  // Préstamos general: todos los préstamos, sin filtrar por temporada
  await nav.getByRole('link', { name: 'Préstamos', exact: true }).click();
  await expect(page).toHaveURL(/\/administracion\/material\/prestamos$/);
  await expect(page.getByRole('heading', { name: 'Préstamos', level: 1 })).toBeVisible();
  await nav.getByRole('link', { name: 'Temporadas', exact: true }).click();
  await expect(page).toHaveURL(/\/administracion\/temporadas$/);
});

test('histórico: año, número de socios, inicio y fin; editar días y canciones @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockTemporadas(page);
  await page.goto('/administracion/temporadas');
  const fila = page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: '2026', exact: true }) });
  await expect(fila.getByRole('cell').nth(1)).toHaveText('4');
  await expect(fila.getByRole('cell').nth(2)).toHaveText('1 sept 2025');
  await expect(fila.getByRole('cell').nth(3)).toHaveText('30 abr 2026');
  await expect(page.getByRole('row').filter({ hasText: '2027' })).toContainText('actual');
  await fila.getByRole('link', { name: '2026', exact: true }).click();
  await expect(page).toHaveURL(/temporadas\/1\/prestamos$/);
  await expect(page.getByRole('heading', { name: 'Temporada 2026', level: 1 })).toBeVisible();
  const pestanas = page.getByRole('navigation', { name: 'Apartados de la temporada' });
  await expect(pestanas.getByRole('link')).toHaveText([
    'Préstamos',
    'Socios',
    'Ensayos',
    'Canciones',
    'Gastos',
    'Configuración',
  ]);
  await expect(pestanas.getByRole('link', { name: 'Préstamos' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await pestanas.getByRole('link', { name: 'Configuración' }).click();
  await expect(page).toHaveURL(/temporadas\/1\/configuracion$/);
  await expect(page.getByRole('button', { name: '2025-09-06' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: '2025-09-13' }).click();
  await expect(page.getByRole('button', { name: '2025-09-13' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const pide = page.waitForRequest(
    (r) => r.method() === 'PUT' && r.url().endsWith('/temporadas/1'),
  );
  await page.getByRole('button', { name: 'Guardar temporada' }).click();
  const body = (await pide).postDataJSON();
  expect(body.dias).toEqual(['2025-09-06', '2025-09-13']);
  await expect(page.getByRole('status')).toHaveText('Temporada guardada');
});

test('ensayos: matriz socio × día; marcar guarda la asistencia @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const puestas = await mockTemporadas(page);
  await page.goto('/administracion/temporadas/2/ensayos');
  await expect(page.getByRole('heading', { name: 'Temporada 2027', level: 1 })).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Apartados de la temporada' })
      .getByRole('link', { name: 'Ensayos' }),
  ).toHaveAttribute('aria-current', 'page');
  const ana = page.getByRole('checkbox', { name: /^María Isabel Ruiz, .*5/ });
  await expect(ana).toBeChecked();
  const jaime = page.getByRole('checkbox', { name: /^Jaime Lorente, .*12/ });
  await jaime.check();
  await expect.poll(() => puestas.length).toBe(1);
  expect(puestas[0]).toEqual({ id: 11, fecha: '2026-09-12', marcada: true });
  // El recuento va junto al nombre y cambia al marcar y desmarcar
  const recuento = page.getByRole('rowheader', { name: /^Jaime Lorente/ }).locator('.matrix-count');
  await expect(recuento).toHaveText('1/2');
  // Y el total de cada día, bajo su fecha en la cabecera
  await expect(page.locator('thead .matrix-day')).toHaveText(['1', '1']);
  await jaime.uncheck();
  await expect(recuento).toHaveText('0/2');
  await expect(page.locator('thead .matrix-day')).toHaveText(['1', '0']);
});

test('pestaña socios: solo los asignados a ella @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockTemporadas(page);
  await page.route('**/api/v1/socios', (r) =>
    r.fulfill({
      json: [
        {
          numeroSocio: 1,
          nombre: 'Asignada',
          apellidos: '2027',
          estado: 'activo',
          fechaAlta: '2025-01-01',
          asignaciones: [{ temporada: 2027, instrumento: 'Tambor', desfase: null }],
        },
        {
          numeroSocio: 2,
          nombre: 'Solo',
          apellidos: '2026',
          estado: 'activo',
          fechaAlta: '2025-01-01',
          asignaciones: [{ temporada: 2026, instrumento: 'Tambor', desfase: null }],
        },
      ],
    }),
  );
  await page.route('**/api/v1/articulos', (r) => r.fulfill({ json: [] }));
  await page.goto('/administracion/temporadas/2/socios');
  await expect(page.getByRole('heading', { name: /Temporada 2027/, level: 1 })).toContainText(
    'actual',
  );
  await expect(page.getByRole('link', { name: 'Asignada 2027', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Solo 2026', exact: true })).toHaveCount(0);
});

test('listado de temporadas en el móvil: fichas compactas con etiquetas @interfaz', async ({
  page,
}) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await mockTemporadas(page);
    await page.goto('/administracion/temporadas');
    const fila = page
      .getByRole('row')
      .filter({ has: page.getByRole('link', { name: '2026', exact: true }) });
    await expect(fila).toBeVisible();
    const etiquetas = await fila
      .locator('td[data-label]')
      .evaluateAll((c) =>
        c.map((x) => getComputedStyle(x, '::before').content.replace(/"/g, '').trim()),
      );
    expect(etiquetas).toEqual(['Socios', 'Del', 'al']);
    const caja = (await fila.boundingBox())!;
    expect(caja.height).toBeLessThan(150);
    // Nada se sale por los lados y los botones quedan a la altura del título
    for (const celda of await fila.locator('td').all()) {
      const c = (await celda.boundingBox())!;
      expect(c.x).toBeGreaterThanOrEqual(caja.x - 1);
      expect(c.x + c.width).toBeLessThanOrEqual(caja.x + caja.width + 1);
    }
    const editar = (await fila
      .getByRole('link', { name: 'Editar la temporada 2026' })
      .boundingBox())!;
    expect(editar.y - caja.y).toBeLessThan(40);
  }
});

test('barra inferior: «Temporada actual» abre la que está en curso, también desde otra @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTemporadas(page);
  const enlace = page
    .getByRole('group', { name: 'Accesos principales' })
    .getByRole('link', { name: 'Temporada actual' });
  // Desde una antigua: cambia de temporada de verdad, no solo la dirección
  await page.goto('/administracion/temporadas/1/prestamos');
  await expect(page.getByRole('heading', { name: /Temporada 2026/, level: 1 })).toBeVisible();
  await expect(enlace).not.toHaveAttribute('aria-current');
  await enlace.click();
  await expect(page).toHaveURL(/\/temporadas\/2\/prestamos$/);
  await expect(page.getByRole('heading', { name: /Temporada 2027/, level: 1 })).toBeVisible();
  await expect(enlace).toHaveAttribute('aria-current', 'page');
  // Las pestañas llegan a esa temporada, y su configuración no es la de una nueva
  await page.goto('/administracion/temporadas/actual/configuracion');
  await expect(page).toHaveURL(/\/temporadas\/2\/configuracion$/);
  await expect(page.getByRole('button', { name: '2026-09-12' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
