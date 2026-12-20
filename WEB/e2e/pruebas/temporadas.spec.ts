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
  // Préstamos: los de la temporada actual, en su pestaña
  await nav.getByRole('link', { name: 'Préstamos', exact: true }).click();
  await expect(page).toHaveURL(/\/administracion\/temporadas\/2\/prestamos$/);
  await expect(page.getByRole('heading', { name: /Temporada 2027/, level: 1 })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Préstamos', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  // La antigua lista general lleva también a la temporada actual
  await page.goto('/administracion/material/prestamos');
  await expect(page).toHaveURL(/\/administracion\/temporadas\/2\/prestamos$/);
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
    'Notas',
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

test('ensayos: registro del día; marcar guarda la asistencia @interfaz', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-12T20:00:00'));
  const puestas = await mockTemporadas(page);
  await page.goto('/administracion/temporadas/2/ensayos');
  await expect(page.getByRole('heading', { name: 'Temporada 2027', level: 1 })).toBeVisible();
  const registro = page.getByRole('region', { name: 'Registro del día' });
  const dia = registro.getByRole('heading', { level: 2 });
  // Se abre en el ensayo de hoy
  await expect(dia).toHaveText('Sábado, 12 de septiembre');
  const jaime = registro.getByRole('checkbox', { name: 'Jaime Lorente' });
  const fila = registro.getByRole('listitem').filter({ hasText: 'Jaime Lorente' });
  await jaime.check();
  await expect.poll(() => puestas.length).toBe(1);
  expect(puestas[0]).toEqual({ id: 11, fecha: '2026-09-12', marcada: true });
  await expect(fila).toContainText('1/2');
  await expect(registro).toContainText('1 de 2 asistieron');
  await jaime.uncheck();
  await expect(fila).toContainText('0/2');
  // Ensayo anterior: otra lista de marcas
  await registro.getByRole('button', { name: 'Ensayo anterior' }).click();
  await expect(dia).toHaveText('Sábado, 5 de septiembre');
  await expect(registro.getByRole('checkbox', { name: 'María Isabel Ruiz' })).toBeChecked();
  await expect(registro.getByRole('button', { name: 'Ensayo anterior' })).toBeDisabled();
});

test('ensayos: el calendario solo deja elegir días con ensayo y «Hoy» vuelve @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2026-09-14T20:00:00'));
  await mockTemporadas(page);
  await page.goto('/administracion/temporadas/2/ensayos');
  const registro = page.getByRole('region', { name: 'Registro del día' });
  const dia = registro.getByRole('heading', { level: 2 });
  // Hoy no hay ensayo: se abre en el último que hubo
  await expect(dia).toHaveText('Sábado, 12 de septiembre');
  await registro.getByRole('button', { name: 'Elegir día en el calendario' }).click();
  const cal = registro.getByRole('group', { name: 'Calendario de ensayos' });
  await expect(cal).toContainText('Septiembre de 2026');
  await expect(cal.getByRole('button', { name: 'Domingo, 6 de septiembre' })).toBeDisabled();
  await cal.getByRole('button', { name: 'Sábado, 5 de septiembre, ensayo' }).click();
  await expect(cal).toBeHidden();
  await expect(dia).toHaveText('Sábado, 5 de septiembre');
  await registro.getByRole('button', { name: 'Hoy' }).click();
  await expect(registro.getByText('Este día no hay ensayo en la temporada')).toBeVisible();
});

test('ensayos: la matriz es de consulta y lleva al registro de cada día @interfaz', async ({
  page,
}) => {
  await mockTemporadas(page);
  await page.goto('/administracion/temporadas/2/ensayos');
  await page.getByRole('button', { name: 'Matriz' }).click();
  const tabla = page.getByRole('table');
  await expect(tabla.getByRole('checkbox')).toHaveCount(0);
  await expect(
    tabla.getByRole('rowheader', { name: /^María Isabel Ruiz/ }).locator('.matrix-count'),
  ).toHaveText('1/2');
  await expect(page.locator('thead .matrix-day')).toHaveText(['1', '0']);
  await tabla
    .getByRole('button', { name: 'Abrir el registro del Sábado, 5 de septiembre' })
    .click();
  await expect(page.getByRole('heading', { name: 'Sábado, 5 de septiembre' })).toBeVisible();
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

test('listado de temporadas en el móvil: año arriba y socios y fechas debajo @interfaz', async ({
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
    // Dos líneas: el año y, debajo, los socios y las fechas
    await expect(fila.locator('.fila-sub')).toHaveText('4 socios · 1 sept 2025 – 30 abr 2026');
    const caja = (await fila.boundingBox())!;
    expect(caja.height).toBeLessThan(150);
    // Nada se sale por los lados y los botones quedan a la altura del título
    for (const celda of await fila.locator('td').filter({ visible: true }).all()) {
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

test('notas de la temporada: añadir, editar y borrar @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTemporadas(page);
  let siguiente = 2;
  let notas = [
    {
      id: 1,
      temporadaId: 2,
      texto: 'Pedir los parches en octubre',
      registradoPor: 'admin',
      registradoEn: '2026-10-02T18:00:00',
      editadoEn: null as string | null,
    },
  ];
  await page.route('**/api/v1/temporadas/2/notas', async (route) => {
    if (route.request().method() === 'POST') {
      const n = {
        ...notas[0],
        id: siguiente++,
        texto: route.request().postDataJSON().texto,
        registradoEn: '2026-12-19T10:00:00',
      };
      notas = [n, ...notas];
      return route.fulfill({ status: 201, json: n });
    }
    return route.fulfill({ json: notas });
  });
  await page.route('**/api/v1/notas/*', async (route) => {
    const id = Number(route.request().url().split('/').pop());
    if (route.request().method() === 'DELETE') {
      notas = notas.filter((n) => n.id !== id);
      return route.fulfill({ status: 204, body: '' });
    }
    const n = notas.find((x) => x.id === id)!;
    Object.assign(n, {
      texto: route.request().postDataJSON().texto,
      editadoEn: '2026-12-19T11:00:00',
    });
    return route.fulfill({ json: n });
  });

  await page.goto('/administracion/temporadas/2/notas');
  const tab = page
    .getByRole('navigation', { name: 'Apartados de la temporada' })
    .getByRole('link', { name: 'Notas' });
  await expect(tab).toHaveAttribute('aria-current', 'page');
  const lista = page.getByRole('region', { name: 'Notas de la temporada' });
  await expect(lista.getByRole('listitem')).toHaveCount(1);
  await expect(lista).toContainText('2 oct 2026 · admin');

  // Añadir: la nueva, la primera
  const anadir = page.getByRole('button', { name: 'Añadir nota' });
  await expect(anadir).toBeDisabled();
  await page.getByRole('textbox', { name: 'Nueva nota' }).fill('Faltaron hábitos infantiles');
  await anadir.click();
  await expect(lista.getByRole('listitem').first()).toContainText('Faltaron hábitos infantiles');
  await expect(page.getByRole('textbox', { name: 'Nueva nota' })).toHaveValue('');

  // Editar
  // La segunda: al editarla, su texto pasa a un campo y ya no se puede buscar por él
  const parches = lista.getByRole('listitem').nth(1);
  await expect(parches).toContainText('parches');
  await parches.getByRole('button', { name: 'Editar la nota' }).click();
  await parches
    .getByRole('textbox', { name: 'Texto de la nota' })
    .fill('Pedir los parches en septiembre');
  await parches.getByRole('button', { name: 'Guardar' }).click();
  await expect(parches).toContainText('Pedir los parches en septiembre');
  await expect(parches).toContainText('editada');

  // Borrar, con confirmación
  await parches.getByRole('button', { name: 'Borrar la nota' }).click();
  await parches.getByRole('button', { name: 'Confirmar borrado de la nota' }).click();
  await expect(lista.getByRole('listitem')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('inicio: temporada actual con accesos a sus pestañas y a la música @interfaz', async ({
  page,
}) => {
  await mockTemporadas(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Temporada 2027');
  // Sin las cifras sueltas: una barra con la parte de la temporada hecha (ensayos pasados / total)
  await expect(page.locator('.stat-card')).toHaveCount(0);
  const barra = page.getByRole('progressbar', { name: 'Temporada completada' });
  const pasados = t2027.dias.filter((d) => d <= new Date().toLocaleDateString('sv-SE')).length;
  const pct = Math.round((pasados / t2027.dias.length) * 100);
  await expect(barra).toHaveAttribute('aria-valuenow', String(pct));
  await expect(page.getByText(`${pasados} de ${t2027.dias.length} ensayos hechos`)).toBeVisible();
  const pestanas = page.getByRole('navigation', { name: 'Pestañas de la temporada actual' });
  await expect(pestanas.getByRole('link')).toHaveCount(7);
  await expect(page.getByRole('navigation', { name: 'Música' }).getByRole('link')).toHaveText([
    /Canciones/,
    /Estudio/,
    /Repertorio/,
  ]);
  await pestanas.getByRole('link', { name: /^Socios/ }).click();
  await expect(page).toHaveURL(/\/administracion\/temporadas\/2\/socios$/);
  // En el móvil, cada cifra ocupa su fila y las tarjetas no desbordan
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/inicio');
  await expect(page.locator('.ini-card').first()).toBeVisible();
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(ancho).toBeLessThanOrEqual(390);
});
