import { test, expect, Page } from '@playwright/test';
import { mockRepertorio } from '../fixtures/repertorio';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const foto = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });
const temporadas = [
  { id: 2, anio: 2027, fechaInicio: '2026-09-01', fechaFin: '2027-04-30', socios: 1, actual: true },
  {
    id: 1,
    anio: 2026,
    fechaInicio: '2025-09-01',
    fechaFin: '2026-04-30',
    socios: 1,
    actual: false,
  },
];
const pieza = (id: number, identificador: string, articuloId: number) => ({
  id,
  identificador,
  articuloId,
  grupoEdad: 'Adulto',
  talla: null,
  estado: 'disponible',
  ubicacion: null,
  notas: null,
  prestado: false,
});

/** API de préstamos con memoria: las reglas completas se prueban en la API. */
async function mockPrestamos(page: Page) {
  await mockRepertorio(page);
  const piezas = [pieza(1, 'TA1', 1), pieza(2, 'HA3', 2)];
  const hitos: any[] = [];
  const prestamos: any[] = [];
  const enviados: any[] = [];
  const estado = (p: any) =>
    p.lineas.every((l: any) => l.fechaDevolucion)
      ? 'devuelto'
      : p.lineas.some((l: any) => l.fechaPrestamo && !l.fechaDevolucion)
        ? 'en curso'
        : 'reservado';
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/.*\/api\/v1\//, '');
    const method = route.request().method();
    const json = (v: unknown, status = 200) => route.fulfill({ status, json: v });
    if (path === 'temporadas') return json(temporadas);
    const t = path.match(/^temporadas\/(\d+)$/);
    if (t) return json({ ...temporadas.find((x) => x.id === +t[1]), dias: [], canciones: [] });
    if (path === 'socios')
      return json([
        { numeroSocio: 1, nombre: 'Ana', apellidos: 'Pérez', estado: 'activo', asignaciones: [] },
      ]);
    if (path === 'articulos')
      return json([
        { id: 1, nombre: 'Tambor', requiereFianza: true },
        { id: 2, nombre: 'Hábito', requiereFianza: false },
      ]);
    if (path === 'materiales') return json(piezas);
    if (path === 'administracion/config') return json({ fianzaPorPieza: 20 });
    if (path.startsWith('catalogos/')) return json([]);
    if (/^adjuntos\/\d+$/.test(path)) return route.fulfill({ body: PNG, contentType: 'image/png' });
    if (path === 'prestamos' && method === 'POST') {
      const b = route.request().postDataJSON();
      enviados.push(b);
      const p = {
        ...b,
        id: 1,
        estado: 'reservado',
        fechaPrestamo: null,
        fianzaPagada: false,
        fianzaDevuelta: false,
        lineas: b.lineas.map((l: any) => ({
          materialId: l.materialId,
          fechaPrestamo: null,
          fechaDevolucion: null,
        })),
      };
      prestamos.push(p);
      return json(p, 201);
    }
    if (path === 'prestamos') return json(prestamos.map((x) => ({ ...x, estado: estado(x) })));
    if (path === 'prestamos/1/adjuntos') return json([]);
    const p = prestamos[0];
    if (path === 'prestamos/1') return json({ ...p, estado: estado(p) });
    if (path === 'prestamos/1/hitos' && method === 'GET') return json(hitos);
    if (path === 'prestamos/1/hitos') {
      const cuerpo = route.request().postDataBuffer()!.toString('utf8');
      const d = JSON.parse(/\r\n\r\n(\{.*?\})\r\n/s.exec(cuerpo)![1]);
      const nombres = [...cuerpo.matchAll(/name="fotos"; filename="([^"]+)"/g)].map((m) => m[1]);
      enviados.push({ ...d, nombres });
      for (const l of p.lineas.filter((x: any) => d.piezas.includes(x.materialId)))
        l[d.tipo === 'ENTREGA' ? 'fechaPrestamo' : 'fechaDevolucion'] = d.fecha;
      if (d.tipo === 'ENTREGA') p.fechaPrestamo ??= d.fecha;
      if (d.tipo === 'FIANZA_PAGADA')
        Object.assign(p, { fianzaPagada: true, fianzaImporte: d.importe });
      if (d.tipo === 'FIANZA_DEVUELTA') p.fianzaDevuelta = true;
      const h = {
        ...d,
        id: hitos.length + 1,
        registradoPor: 'admin',
        piezas: piezas
          .filter((x) => d.piezas.includes(x.id))
          .map(({ id, identificador }) => ({ id, identificador })),
        fotos: nombres.map((nombre, i) => ({ id: 100 + i, nombre, tipo: 'image/png' })),
      };
      hitos.push(h);
      return json(h, 201);
    }
    const borrar = path.match(/^prestamos\/1\/hitos\/(\d+)$/);
    if (borrar && method === 'DELETE') {
      const [h] = hitos.splice(
        hitos.findIndex((x) => x.id === +borrar[1]),
        1,
      );
      if (h.tipo === 'FIANZA_DEVUELTA') p.fianzaDevuelta = false;
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fallback();
  });
  return enviados;
}

for (const width of [390, 1440]) {
  test(`préstamo: entrega, fianza y devolución con texto y fotos a ${width}px @interfaz`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const enviados = await mockPrestamos(page);
    // Desde una temporada, el préstamo nuevo es de esa temporada
    await page.goto('/administracion/temporadas/1/prestamos');
    await page.getByRole('link', { name: 'Nuevo préstamo' }).click();
    await expect(
      page.getByRole('combobox', { name: 'Temporada', exact: true }).locator('option:checked'),
    ).toHaveText('2026');
    await page
      .getByRole('combobox', { name: 'Socio', exact: true })
      .selectOption({ label: 'Ana Pérez' });
    await page
      .getByRole('combobox', { name: 'Material', exact: true })
      .selectOption({ label: 'TA1 · Tambor · disponible' });
    await page.getByRole('button', { name: 'Añadir pieza' }).click();
    await page
      .getByRole('combobox', { name: 'Material', exact: true })
      .nth(1)
      .selectOption({ label: 'HA3 · Hábito · disponible' });
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page).toHaveURL(/prestamos\/1$/);
    expect(enviados[0]).toMatchObject({ temporadaId: 1, socioId: 1, fianzaImporte: 20 });

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Préstamo de Ana Pérez');
    const seguimiento = page.getByRole('region', { name: 'Seguimiento' });
    const paso = (tipo: string) => seguimiento.locator(`[data-paso="${tipo}"]`);

    // 1. Entrega: exige el estado por escrito y una foto
    await expect(paso('ENTREGA')).toContainText('Pendiente: TA1, HA3');
    await paso('ENTREGA').getByRole('button', { name: 'Registrar entrega' }).click();
    const guardar = paso('ENTREGA').getByRole('button', { name: 'Registrar entrega' });
    await expect(guardar).toBeDisabled();
    await paso('ENTREGA').getByLabel('Estado del material').fill('Un golpe en el aro');
    await expect(guardar).toBeDisabled();
    await paso('ENTREGA')
      .getByLabel('Añadir fotos')
      .setInputFiles([foto('aro.png'), foto('parche.png')]);
    await expect(page.locator('dialog[open]')).toHaveCount(0); // en su sitio, sin ventanas
    await guardar.click();
    await expect(paso('ENTREGA')).toContainText('Un golpe en el aro');
    await expect(paso('ENTREGA').getByRole('img')).toHaveCount(2);
    await expect(paso('ENTREGA').locator('.hito-meta')).toContainText('TA1, HA3');
    expect(enviados[1]).toMatchObject({
      tipo: 'ENTREGA',
      piezas: [1, 2],
      nombres: ['aro.png', 'parche.png'],
    });
    await expect(page.locator('form .status-pill')).toHaveText('en curso');

    // 2. Fianza pagada: propone el importe del préstamo
    await paso('FIANZA_PAGADA').getByRole('button', { name: 'Registrar pago' }).click();
    await expect(paso('FIANZA_PAGADA').getByLabel('Importe (€)')).toHaveValue('20');
    await paso('FIANZA_PAGADA').getByRole('button', { name: 'Registrar pago' }).click();
    await expect(paso('FIANZA_PAGADA')).toContainText('20,00 €');

    // 3. Devolución por partes: primero solo el tambor
    await paso('DEVOLUCION').getByRole('button', { name: 'Registrar devolución' }).click();
    await paso('DEVOLUCION').getByRole('checkbox', { name: 'HA3' }).uncheck();
    await paso('DEVOLUCION').getByLabel('Estado del material').fill('Igual que se entregó');
    await paso('DEVOLUCION').getByLabel('Añadir fotos').setInputFiles(foto('vuelta.png'));
    await paso('DEVOLUCION').getByRole('button', { name: 'Registrar devolución' }).click();
    await expect(paso('DEVOLUCION')).toContainText('Pendiente: HA3');
    await expect(page.locator('form .status-pill')).toHaveText('en curso');
    await paso('DEVOLUCION').getByRole('button', { name: 'Registrar devolución' }).click();
    // Al devolver, las fotos son opcionales: basta con el estado por escrito
    await expect(paso('DEVOLUCION').getByText('Hace falta al menos una.')).toHaveCount(0);
    await paso('DEVOLUCION').getByLabel('Estado del material').fill('Limpio');
    await paso('DEVOLUCION').getByRole('button', { name: 'Registrar devolución' }).click();
    await expect(page.locator('form .status-pill')).toHaveText('devuelto');
    expect(enviados.slice(3).map((e) => e.piezas)).toEqual([[1], [2]]);

    // 4. Fianza devuelta, y deshacer un registro equivocado
    await paso('FIANZA_DEVUELTA')
      .getByRole('button', { name: 'Registrar devolución de fianza' })
      .click();
    await paso('FIANZA_DEVUELTA')
      .getByRole('button', { name: 'Registrar devolución de fianza' })
      .click();
    await expect(paso('FIANZA_DEVUELTA')).toHaveClass(/hecho/);
    await paso('FIANZA_DEVUELTA')
      .getByRole('button', { name: 'Deshacer: Fianza devuelta' })
      .click();
    await paso('FIANZA_DEVUELTA').getByRole('button', { name: 'Deshacer', exact: true }).click();
    await expect(paso('FIANZA_DEVUELTA')).not.toHaveClass(/hecho/);

    // Con cambios sin guardar no se registran pasos (se perderían)
    await page.getByLabel('Notas', { exact: true }).fill('Otra cosa');
    await expect(seguimiento).toContainText('Guarda los cambios del préstamo antes');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);

    // En la lista: material devuelto y fianza pendiente de devolver
    await page.goto('/administracion/temporadas/1/prestamos');
    await expect(page.getByText('Devolver fianza').filter({ visible: true })).toHaveCount(1);
    const fila = page.getByRole('row').filter({ hasText: 'Ana Pérez' });
    await expect(fila).toContainText('TA1, HA3');
    await expect(fila).not.toContainText('#');
    await page.goto('/administracion/temporadas/2/prestamos');
    await expect(page.getByRole('link', { name: 'Ana Pérez', exact: true })).toHaveCount(0);
  });
}

test('préstamo: los pasos pueden ir en otro orden y el cronograma los coloca por fecha @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await mockPrestamos(page);
  await page.goto('/administracion/material/prestamos/nuevo');
  await page
    .getByRole('combobox', { name: 'Socio', exact: true })
    .selectOption({ label: 'Ana Pérez' });
  await page
    .getByRole('combobox', { name: 'Material', exact: true })
    .selectOption({ label: 'TA1 · Tambor · disponible' });
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  const seguimiento = page.getByRole('region', { name: 'Seguimiento' });
  const paso = (tipo: string) => seguimiento.locator(`[data-paso="${tipo}"]`);
  const orden = () =>
    seguimiento
      .locator('[data-paso]')
      .evaluateAll((l) => l.map((x) => x.getAttribute('data-paso')));
  const registrar = async (tipo: string, boton: string, fecha: string) => {
    await paso(tipo).getByRole('button', { name: boton }).click();
    await paso(tipo).getByLabel('Fecha').fill(fecha);
    if (tipo === 'ENTREGA') {
      await paso(tipo).getByLabel('Estado del material').fill('Bien');
      await paso(tipo).getByLabel('Añadir fotos').setInputFiles(foto('a.png'));
    }
    await paso(tipo).getByRole('button', { name: boton }).click();
    await expect(paso(tipo)).toHaveClass(/hecho/);
  };
  // Paga la fianza antes de llevarse el material, y se le devuelve con el material todavía fuera
  await registrar('FIANZA_PAGADA', 'Registrar pago', '2026-12-01');
  expect(await orden()).toEqual(['FIANZA_PAGADA', 'ENTREGA', 'DEVOLUCION', 'FIANZA_DEVUELTA']);
  await registrar('ENTREGA', 'Registrar entrega', '2026-12-05');
  await registrar('FIANZA_DEVUELTA', 'Registrar devolución de fianza', '2026-12-10');
  expect(await orden()).toEqual(['FIANZA_PAGADA', 'ENTREGA', 'FIANZA_DEVUELTA', 'DEVOLUCION']);
  await expect(page.locator('form .status-pill')).toHaveText('en curso');
  await expect(
    paso('DEVOLUCION').getByRole('button', { name: 'Registrar devolución' }),
  ).toBeEnabled();
});

test('fotos: en el móvil hay un botón que abre la cámara; en el ordenador, no @interfaz', async ({
  browser,
  baseURL,
}) => {
  for (const movil of [true, false]) {
    const contexto = await browser.newContext({
      baseURL,
      viewport: { width: movil ? 390 : 1440, height: 900 },
      isMobile: movil,
      hasTouch: movil,
    });
    const page = await contexto.newPage();
    const enviados = await mockPrestamos(page);
    await page.goto('/administracion/material/prestamos/nuevo');
    await page.getByRole('combobox', { name: 'Socio', exact: true }).selectOption({ index: 1 });
    await page.getByRole('combobox', { name: 'Material', exact: true }).selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    const paso = page.locator('[data-paso="ENTREGA"]');
    await paso.getByRole('button', { name: 'Registrar entrega' }).click();
    const camara = paso.getByLabel('Hacer foto');
    await expect(paso.getByText('Añadir fotos')).toBeVisible();
    if (movil) {
      await expect(paso.getByText('Hacer foto')).toBeVisible();
      await expect(camara).toHaveAttribute('capture', 'environment');
      // Dos fotos seguidas, una a una
      await camara.setInputFiles(foto('camara1.png'));
      await camara.setInputFiles(foto('camara2.png'));
      await paso.getByLabel('Estado del material').fill('Bien');
      await paso.getByRole('button', { name: 'Registrar entrega' }).click();
      await expect(paso).toHaveClass(/hecho/);
      expect(enviados[1].nombres).toEqual(['camara1.png', 'camara2.png']);
    } else {
      await expect(paso.getByText('Hacer foto')).toBeHidden();
    }
    await contexto.close();
  }
});
