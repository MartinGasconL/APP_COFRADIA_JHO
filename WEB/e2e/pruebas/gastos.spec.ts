import { test, expect, Page } from '@playwright/test';
import { mockRepertorio } from '../fixtures/repertorio';

const temporada = {
  id: 2,
  anio: 2027,
  fechaInicio: '2026-09-01',
  fechaFin: '2027-04-30',
  actual: true,
  dias: [],
  canciones: [],
};

async function mockGastos(page: Page) {
  await mockRepertorio(page);
  const estado = { falla: false, altas: 0, subidas: [] as string[], comercios: [] as string[] };
  let apuntes: any[] = [
    {
      id: 1,
      tipo: 'ABONO',
      fecha: '2026-12-05',
      titulo: 'Cuota de temporada',
      descripcion: null,
      importe: 60.1,
      formaPago: 'EFECTIVO',
      socioId: 10,
      socioNombre: 'Rebeca Ruiz',
      comercio: null,
      contraparte: null,
      registradoPor: 'admin',
      adjuntos: [],
      estado: 'PAGADO',
      hechoPorSocioId: null,
      hechoPorNombre: null,
      hechoPor: null,
    },
    {
      id: 2,
      tipo: 'GASTO',
      fecha: '2026-12-01',
      titulo: 'Parches de bombo',
      descripcion: 'Dos parches para la temporada',
      importe: 45.9,
      formaPago: 'TRANSFERENCIA',
      socioId: null,
      socioNombre: null,
      comercio: 'Percusión Aragón',
      contraparte: null,
      registradoPor: 'admin',
      adjuntos: [
        { id: 90, nombre: 'factura.pdf', tipo: 'application/pdf' },
        { id: 91, nombre: 'tique.jpg', tipo: 'image/jpeg' },
      ],
      estado: 'PENDIENTE_CARGO',
      hechoPorSocioId: 10,
      hechoPorNombre: 'Rebeca Ruiz',
      hechoPor: null,
    },
  ];
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/.*\/api\/v1\//, '');
    const method = route.request().method();
    if (path === 'temporadas/2') return route.fulfill({ json: temporada });
    if (['prestamos', 'articulos', 'materiales'].includes(path)) return route.fulfill({ json: [] });
    if (path === 'socios')
      return route.fulfill({
        json: [
          { numeroSocio: 3, nombre: 'Álvaro', apellidos: 'Pérez', junta: false, asignaciones: [] },
          { numeroSocio: 10, nombre: 'Rebeca', apellidos: 'Ruiz', junta: false, asignaciones: [] },
          { numeroSocio: 12, nombre: 'José', apellidos: 'Lacasa', junta: true, asignaciones: [] },
        ],
      });
    if (path === 'catalogos/comercios') {
      if (method === 'GET') return route.fulfill({ json: [{ id: 1, nombre: 'Percusión Aragón' }] });
      estado.comercios.push(route.request().postDataJSON().nombre);
      return route.fulfill({ status: 201, json: { id: 2, ...route.request().postDataJSON() } });
    }
    if (path === 'temporadas/2/apuntes') {
      if (method === 'GET') return route.fulfill({ json: apuntes });
      estado.altas++;
      const a = {
        ...route.request().postDataJSON(),
        id: 3,
        socioNombre: null,
        registradoPor: 'admin',
        adjuntos: [],
      };
      apuntes = [a, ...apuntes];
      return route.fulfill({ status: 201, json: a });
    }
    const adjuntos = path.match(/^apuntes\/(\d+)\/adjuntos$/);
    if (adjuntos) {
      const cuerpo = route.request().postDataBuffer()?.toString('latin1') ?? '';
      const nombre = /filename="([^"]+)"/.exec(cuerpo)![1];
      if (estado.falla && nombre.endsWith('.pdf'))
        return route.fulfill({ status: 500, json: { detail: 'Disco lleno' } });
      estado.subidas.push(nombre);
      const f = { id: 100 + estado.subidas.length, nombre, tipo: '' };
      apuntes.find((a) => a.id === +adjuntos[1]).adjuntos.push(f);
      return route.fulfill({ status: 201, json: f });
    }
    const uno = path.match(/^apuntes\/(\d+)$/);
    if (uno && method === 'DELETE') {
      apuntes = apuntes.filter((a) => a.id !== +uno[1]);
      return route.fulfill({ status: 204, body: '' });
    }
    if (uno) {
      const a = apuntes.find((x) => x.id === +uno[1]);
      Object.assign(a, route.request().postDataJSON());
      return route.fulfill({ json: a });
    }
    const adjunto = path.match(/^adjuntos\/(\d+)$/);
    if (adjunto && method === 'DELETE') {
      for (const a of apuntes)
        a.adjuntos = a.adjuntos.filter((f: { id: number }) => f.id !== +adjunto[1]);
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fallback();
  });
  return estado;
}

const tarjeta = (page: Page, nombre: string) =>
  page.locator('.stat-card').filter({ has: page.getByText(nombre, { exact: true }) });

test('gastos: pestaña con totales, filtros y borrado @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockGastos(page);
  await page.goto('/administracion/temporadas/2');
  await page
    .getByRole('navigation', { name: 'Apartados de la temporada' })
    .getByRole('link', { name: 'Gastos' })
    .click();
  await expect(page).toHaveURL(/temporadas\/2\/gastos$/);
  await expect(tarjeta(page, 'Abonos')).toContainText('60,10 €');
  await expect(tarjeta(page, 'Gastos')).toContainText('45,90 €');
  await expect(tarjeta(page, 'Saldo')).toContainText('14,20 €');
  await expect(tarjeta(page, 'Saldo')).toContainText('Efectivo 60,10 €');
  await expect(tarjeta(page, 'Saldo')).toContainText('-45,90 €');
  await expect(page.getByRole('link', { name: 'factura.pdf' })).toHaveAttribute(
    'href',
    /adjuntos\/90\?ver=true$/,
  );

  await page.getByRole('combobox', { name: /^Tipo/ }).selectOption('GASTO');
  await expect(page.getByText('Cuota de temporada')).toHaveCount(0);
  await page.getByRole('button', { name: 'Borrar Parches de bombo' }).click();
  await page.getByRole('button', { name: 'Confirmar borrado de Parches de bombo' }).click();
  await expect(page.getByText('Parches de bombo')).toHaveCount(0);
  await expect(tarjeta(page, 'Saldo')).toContainText('60,10 €');
});

test('gastos: alta con foto y PDF; si falla un archivo se reintenta sin duplicar @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const estado = await mockGastos(page);
  await page.goto('/administracion/temporadas/2/gastos');
  await page.getByRole('button', { name: 'Nuevo gasto' }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByRole('heading', { name: 'Nuevo gasto' })).toBeVisible();
  await expect(dialogo.getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled();
  await dialogo.getByLabel('Título').fill('Baquetas');
  await dialogo.getByLabel('Importe (€)').fill('12.50');
  await dialogo.getByLabel('Descripción').fill('Para los infantiles');
  await expect(dialogo.getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled(); // falta a quién
  // El comercio nuevo se escribe en el mismo formulario: no se abre otra ventana
  await dialogo.getByRole('button', { name: 'Añadir comercio' }).click();
  const nombre = dialogo.getByRole('textbox', { name: 'Nombre del nuevo comercio' });
  await expect(nombre).toBeFocused();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await nombre.fill('Baquetas Huesca');
  await nombre.press('Enter'); // añade el comercio, no envía el gasto
  await expect(dialogo.getByRole('combobox', { name: 'Comercio' })).toHaveValue(/Baquetas Huesca/);
  expect(estado.altas).toBe(0);
  // Uno que ya existe se elige sin duplicarlo
  await dialogo.getByRole('button', { name: 'Añadir comercio' }).click();
  await nombre.fill('percusión aragón');
  await dialogo.getByRole('button', { name: 'Guardar comercio' }).click();
  await expect(dialogo.getByRole('combobox', { name: 'Comercio' })).toHaveValue(/Percusión Aragón/);
  expect(estado.comercios).toEqual(['Baquetas Huesca']);
  await dialogo.getByRole('combobox', { name: 'Comercio' }).selectOption('Baquetas Huesca');
  await dialogo.getByLabel('Añadir foto o PDF').setInputFiles([
    { name: 'tique.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('foto') },
    { name: 'factura.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
  ]);

  estado.falla = true;
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialogo.getByRole('alert')).toContainText(
    'Los datos se han guardado, pero falló un justificante (Disco lleno)',
  );
  estado.falla = false;
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialogo).toHaveCount(0);
  expect(estado.altas).toBe(1);
  expect(estado.subidas).toEqual(['tique.jpg', 'factura.pdf']);

  const fila = page.getByRole('row').filter({ hasText: 'Baquetas' });
  await expect(fila).toContainText('−12,50 €');
  await expect(fila).toContainText('Efectivo');
  await expect(fila).toContainText('A Baquetas Huesca');
  await expect(fila.getByRole('link')).toHaveText(['tique.jpg', 'factura.pdf']);
});

test('gastos: editar quita el justificante al guardar, no antes @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockGastos(page);
  await page.goto('/administracion/temporadas/2/gastos');
  const fila = page.getByRole('row').filter({ hasText: 'Parches de bombo' });
  const dialogo = page.getByRole('dialog');
  await fila.getByRole('button', { name: 'Editar Parches de bombo' }).click();
  await dialogo.getByRole('button', { name: 'Quitar factura.pdf' }).click();
  await dialogo.getByRole('button', { name: 'Cancelar' }).click();
  await expect(fila.getByRole('link', { name: 'factura.pdf' })).toBeVisible();

  await fila.getByRole('button', { name: 'Editar Parches de bombo' }).click();
  await dialogo.getByLabel('Importe (€)').fill('50');
  await dialogo.getByRole('button', { name: 'Quitar factura.pdf' }).click();
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(fila).toContainText('−50,00 €');
  await expect(fila.getByRole('link', { name: 'factura.pdf' })).toHaveCount(0);
});

test('gastos: un abono es de un socio o de texto libre @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockGastos(page);
  await page.goto('/administracion/temporadas/2/gastos');
  await page.getByRole('button', { name: 'Nuevo abono' }).click();
  const dialogo = page.getByRole('dialog');
  await dialogo.getByLabel('Título').fill('Cuota');
  await dialogo.getByLabel('Importe (€)').fill('30');
  // El socio se busca escribiendo; la junta sale arriba
  const socio = dialogo.getByRole('combobox', { name: 'Socio' });
  const opciones = dialogo.getByRole('listbox', { name: 'Socio' }).getByRole('option');
  await socio.click();
  await expect(opciones).toHaveText([
    'Elige un socio…',
    /José Lacasa\s*Junta/,
    'Álvaro Pérez',
    'Rebeca Ruiz',
  ]);
  await socio.fill('alvaro');
  await expect(opciones).toHaveText(['Álvaro Pérez']);
  await socio.fill('ruiz reb');
  await expect(opciones).toHaveText(['Rebeca Ruiz']);
  await socio.press('Enter');
  await expect(socio).toHaveValue('Rebeca Ruiz');
  await expect(dialogo.getByRole('listbox')).toHaveCount(0);
  const alta = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/apuntes'));
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click();
  expect((await alta).postDataJSON()).toMatchObject({
    tipo: 'ABONO',
    importe: 30,
    formaPago: 'EFECTIVO',
    socioId: 10,
    comercio: null,
    contraparte: null,
  });
  await expect(dialogo).toHaveCount(0);

  await page.getByRole('button', { name: 'Nuevo abono' }).click();
  await dialogo.getByLabel('Título').fill('Subvención');
  await dialogo.getByLabel('Importe (€)').fill('300');
  await dialogo.getByText('Otro', { exact: true }).click();
  await dialogo.getByRole('textbox', { name: 'Nombre' }).fill('Ayuntamiento');
  const otra = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/apuntes'));
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click();
  expect((await otra).postDataJSON()).toMatchObject({ socioId: null, contraparte: 'Ayuntamiento' });
  await expect(dialogo).toHaveCount(0);
  // Sin desbordamiento horizontal en el móvil
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('gastos: estado y quién lo hizo; lo pendiente, aparte @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockGastos(page);
  await page.goto('/administracion/temporadas/2/gastos');
  const parches = page.getByRole('row').filter({ hasText: 'Parches de bombo' });
  await expect(parches.locator('.gas-estado')).toHaveText('Pendiente de cargo');
  await expect(parches).toContainText('Hecho por Rebeca Ruiz');
  await expect(tarjeta(page, 'Pendiente')).toContainText('45,90 €');
  await expect(tarjeta(page, 'Pendiente')).toContainText('Por cargar 45,90 €');
  // Filtrar por estado
  await page.getByRole('combobox', { name: /^Estado/ }).selectOption('PAGADO');
  await expect(page.getByText('Parches de bombo')).toHaveCount(0);
  await page.getByRole('combobox', { name: /^Estado/ }).selectOption('');

  // Un adelanto exige decir quién lo adelantó
  await page.getByRole('button', { name: 'Nuevo gasto' }).click();
  const ventana = page.getByRole('dialog');
  await ventana.getByRole('textbox', { name: 'Título' }).fill('Cuerdas');
  await ventana.getByRole('spinbutton', { name: 'Importe (€)' }).fill('12');
  await ventana.getByRole('combobox', { name: 'Comercio' }).selectOption('Percusión Aragón');
  await ventana.getByRole('combobox', { name: 'Estado' }).selectOption('Adelantado');
  await expect(ventana.getByText('Adelantado por')).toBeVisible();
  const guardar = ventana.getByRole('button', { name: 'Guardar' });
  await expect(guardar).toBeDisabled();
  await ventana.getByText('Otra persona').click();
  await ventana.getByRole('textbox', { name: 'Nombre de quien lo hizo' }).fill('Jaime');
  const alta = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/apuntes'));
  await guardar.click();
  expect((await alta).postDataJSON()).toMatchObject({
    estado: 'ADELANTADO',
    hechoPor: 'Jaime',
    hechoPorSocioId: null,
  });
  await expect(tarjeta(page, 'Pendiente')).toContainText('Por devolver 12,00 €');

  // En un abono no se pregunta ni el estado ni quién lo hizo
  await page.getByRole('button', { name: 'Nuevo abono' }).click();
  await expect(page.getByRole('dialog').getByRole('combobox', { name: 'Estado' })).toHaveCount(0);
  await expect(page.getByRole('dialog').getByText('Hecho por')).toHaveCount(0);
});

test('gastos: ficha de solo lectura con las fotos en miniatura @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockGastos(page);
  await page.route('**/api/v1/adjuntos/91**', (r) =>
    r.fulfill({ path: 'public/favicon.ico', contentType: 'image/png' }),
  );
  await page.goto('/administracion/temporadas/2/gastos');
  // Tocar la fila abre la ficha
  await page.getByRole('row').filter({ hasText: 'Parches de bombo' }).click();
  const ficha = page.getByRole('dialog', { name: /Parches de bombo/ });
  await expect(ficha).toBeVisible();
  await expect(ficha).toContainText('−45,90 €');
  await expect(ficha).toContainText('Percusión Aragón');
  await expect(ficha).toContainText('Rebeca Ruiz');
  await expect(ficha).toContainText('Pendiente de cargo');
  // La foto, en miniatura; el PDF, como enlace
  const mini = ficha.getByRole('button', { name: 'Ampliar foto tique.jpg' });
  await expect(mini.locator('img')).toHaveAttribute('src', /adjuntos\/91\?ver=true$/);
  await expect(ficha.getByRole('link', { name: 'factura.pdf' })).toHaveAttribute(
    'href',
    /adjuntos\/90\?ver=true$/,
  );
  await mini.click();
  const visor = page.getByRole('dialog', { name: 'Foto ampliada' });
  await expect(visor).toBeVisible();
  await visor.getByRole('button', { name: 'Cerrar' }).click();
  await expect(visor).toBeHidden();
  // Desde la ficha se pasa a editar
  await ficha.getByRole('button', { name: 'Editar' }).click();
  await expect(page.getByRole('heading', { name: 'Editar gasto' })).toBeVisible();
});
