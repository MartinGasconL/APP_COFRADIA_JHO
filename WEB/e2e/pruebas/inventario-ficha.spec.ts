import { test, expect, Page } from '@playwright/test';
import { mockRepertorio } from '../fixtures/repertorio';

const escudo = {
  id: 77,
  nombre: 'Escudo grande',
  prefijo: 'EG',
  requiereFianza: false,
  grupoEdad: null,
  estado: 'disponible',
  conCodigo: false,
};
const tambor = {
  ...escudo,
  id: 1,
  nombre: 'Tambor',
  prefijo: 'T',
  conCodigo: true,
};
const unidad = {
  id: 5,
  identificador: 'TA1',
  articuloId: 1,
  grupoEdad: 'Adulto',
  talla: null,
  estado: 'disponible',
  ubicacion: 'Rebeca',
  notas: null,
  prestado: false,
};

// PNG de 1×1 px
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function mockInventario(page: Page) {
  await mockRepertorio(page);
  const puestas: Record<string, unknown>[] = [];
  const fotos: Record<number, { id: number; nombre: string; tipo: string }[]> = {
    77: [{ id: 501, nombre: 'escudo-frente.jpg', tipo: 'image/jpeg' }],
    1: [{ id: 601, nombre: 'tambor.jpg', tipo: 'image/jpeg' }],
  };
  let reparto: { ubicacion: string; cantidad: number }[] = [{ ubicacion: 'Martín', cantidad: 7 }];
  const eventos: Record<string, unknown>[] = [];
  const subidas: string[] = [];
  const borradas: number[] = [];
  const altas: string[] = [];
  const resumen = (a: typeof escudo) => ({
    ...a,
    existencias: a.conCodigo ? 0 : 7,
    ubicaciones: a.conCodigo ? [] : reparto,
    piezas: a.conCodigo ? 1 : 0,
    piezasPrestadas: 0,
    ultimoMovimiento: null,
  });
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/.*\/api\/v1\//, '');
    const method = route.request().method();
    if (path === 'catalogos/ubicaciones' && method === 'POST') {
      altas.push(route.request().postDataJSON().nombre);
      return route.fulfill({
        status: 201,
        json: { id: 10 + altas.length, nombre: route.request().postDataJSON().nombre },
      });
    }
    if (path === 'catalogos/ubicaciones')
      return route.fulfill({
        json: [
          { id: 1, nombre: 'Rebeca' },
          { id: 2, nombre: 'Martín' },
          { id: 3, nombre: 'Jaime' },
        ],
      });
    if (path === 'inventario/articulos')
      return route.fulfill({ json: [resumen(escudo), resumen(tambor)] });
    if (path === 'inventario/articulos/77')
      return route.fulfill({
        json: {
          articulo: resumen(escudo),
          totalCompras: 126,
          totalVentas: 0,
          eventos,
        },
      });
    if (path === 'inventario/articulos/77/movimientos') {
      const b = route.request().postDataJSON();
      puestas.push(b);
      reparto = [
        { ubicacion: 'Martín', cantidad: 7 - b.cantidad },
        { ubicacion: b.ubicacionDestino, cantidad: b.cantidad },
      ];
      eventos.unshift({ ...b, movimientoId: 9, registradoPor: 'admin' });
      return route.fulfill({ status: 201, json: eventos[0] });
    }
    if (path === 'inventario/unidades/5')
      return route.fulfill({
        json: {
          unidad,
          articulo: 'Tambor',
          eventos: [],
          ubicaciones: [
            {
              ubicacion: 'Rebeca',
              desde: '2026-12-14T09:00:00',
              hasta: null,
              registradoPor: 'admin',
            },
          ],
        },
      });
    if (path === 'materiales') return route.fulfill({ json: [unidad] });
    const conFotos = path.match(/^articulos\/(\d+)\/adjuntos$/);
    if (conFotos) {
      const id = +conFotos[1];
      if (method === 'POST') {
        const nombre =
          /filename="([^"]+)"/.exec(route.request().postDataBuffer()?.toString() ?? '')?.[1] ??
          'foto.png';
        subidas.push(nombre);
        const f = { id: 700 + subidas.length, nombre, tipo: 'image/png' };
        fotos[id] = [...(fotos[id] ?? []), f];
        return route.fulfill({ status: 201, json: f });
      }
      return route.fulfill({ json: fotos[id] ?? [] });
    }
    const adjunto = path.match(/^adjuntos\/(\d+)$/);
    if (adjunto && method === 'DELETE') {
      borradas.push(+adjunto[1]);
      for (const k of Object.keys(fotos)) fotos[+k] = fotos[+k].filter((f) => f.id !== +adjunto[1]);
      return route.fulfill({ status: 204, body: '' });
    }
    if (adjunto) return route.fulfill({ body: PNG, contentType: 'image/png' });
    if (path === 'articulos') return route.fulfill({ json: [escudo, tambor] });
    if (['socios', 'prestamos'].includes(path)) return route.fulfill({ json: [] });
    return route.fallback();
  });
  return Object.assign(puestas, { subidas, borradas });
}

test('inventario: columna Ubicación para artículos y unidades @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockInventario(page);
  await page.goto('/administracion/material/inventario');
  const tabla = page.getByRole('table');
  await expect(tabla.getByRole('columnheader', { name: 'Ubicación' })).toBeVisible();
  await expect(tabla.getByRole('row').filter({ hasText: 'Escudo grande' })).toContainText('Martín');
  await expect(tabla.getByRole('row').filter({ hasText: 'TA1' })).toContainText('Rebeca');
});

test('artículo: «Cambiar ubicación» mueve solo la cantidad indicada @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const puestas = await mockInventario(page);
  await page.goto('/administracion/material/inventario');
  await page.getByRole('table').getByRole('button', { name: 'Escudo grande', exact: true }).click();
  const ventana = page.getByRole('dialog', { name: 'Escudo grande' });
  const bloque = ventana.getByRole('region', { name: 'Ubicaciones' });
  await expect(bloque.getByRole('listitem')).toHaveText(['Martín7']);

  await bloque.getByRole('button', { name: 'Cambiar ubicación' }).click();
  const mover = bloque.getByRole('button', { name: 'Mover' });
  await expect(mover).toBeDisabled(); // falta el destino
  await bloque.getByRole('combobox', { name: /^A(\s|$)/ }).selectOption('Rebeca');
  const cantidad = bloque.getByRole('spinbutton', { name: 'Cantidad (máx. 7)' });
  await cantidad.fill('8');
  await expect(mover).toBeDisabled(); // más de las que hay
  await cantidad.fill('2');
  await mover.click();

  await expect(bloque.getByRole('listitem')).toHaveText(['Martín5', 'Rebeca2']);
  expect(puestas[0]).toMatchObject({
    tipo: 'TRASLADO',
    cantidad: 2,
    ubicacion: 'Martín',
    ubicacionDestino: 'Rebeca',
  });
  await expect(
    ventana.getByText('Cambio de ubicación de 2 unidades: Martín → Rebeca'),
  ).toBeVisible();

  await ventana.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Escudo grande' })).toContainText(
    'Martín (5), Rebeca (2)',
  );
});

test('cambiar ubicación: se añade una casa nueva sin salir del formulario @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const puestas = await mockInventario(page);
  await page.goto('/administracion/material/inventario');
  await page.getByRole('table').getByRole('button', { name: 'Escudo grande', exact: true }).click();
  const bloque = page
    .getByRole('dialog', { name: 'Escudo grande' })
    .getByRole('region', { name: 'Ubicaciones' });
  await bloque.getByRole('button', { name: 'Cambiar ubicación' }).click();
  // El origen no se ofrece como destino
  const destino = bloque.getByRole('combobox', { name: 'A', exact: true });
  await expect(destino.locator('option')).toHaveText([
    '+ Nueva ubicación…',
    'Elige ubicación…',
    'Rebeca',
    'Jaime',
  ]);
  await destino.selectOption('+ Nueva ubicación…');
  const nombre = bloque.getByRole('textbox', { name: 'Nombre de la nueva ubicación' });
  await expect(nombre).toBeFocused();
  // Escape vuelve al desplegable sin cerrar nada
  await nombre.press('Escape');
  await expect(destino).toHaveValue('');
  await destino.selectOption('+ Nueva ubicación…');
  await nombre.fill('Casa de Lucía');
  await nombre.press('Enter');
  // Queda elegida y el formulario sigue abierto con lo escrito
  await expect(destino).toHaveValue('Casa de Lucía');
  await bloque.getByRole('spinbutton', { name: 'Cantidad (máx. 7)' }).fill('3');
  await bloque.getByRole('button', { name: 'Mover' }).click();
  await expect(bloque.getByRole('listitem')).toHaveText(['Martín4', 'Casa de Lucía3']);
  expect(puestas[0]).toMatchObject({ ubicacion: 'Martín', ubicacionDestino: 'Casa de Lucía' });
  // Escribir una que ya existe la elige, sin repetirla
  await bloque.getByRole('button', { name: 'Cambiar ubicación' }).click();
  await destino.selectOption('+ Nueva ubicación…');
  await bloque.getByRole('textbox', { name: 'Nombre de la nueva ubicación' }).fill('rebeca');
  await bloque.getByRole('button', { name: 'Guardar ubicación' }).click();
  await expect(destino).toHaveValue('Rebeca');
});

test('unidad con código: su ficha muestra el rastro de ubicaciones @interfaz', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockInventario(page);
  await page.goto('/administracion/material/inventario');
  await page.getByRole('table').getByRole('button', { name: 'TA1', exact: true }).click();
  const rastro = page.getByRole('dialog').getByRole('region', { name: 'Ubicaciones' });
  await expect(rastro.getByRole('listitem')).toHaveCount(1);
  await expect(rastro).toContainText('Rebeca');
  await expect(rastro).toContainText('actual');
});

test('fotos del artículo: galería, ampliar, y añadir/borrar solo al editar @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { subidas, borradas } = await mockInventario(page);
  await page.goto('/administracion/material/inventario');
  await page.getByRole('table').getByRole('button', { name: 'Escudo grande', exact: true }).click();
  const ventana = page.getByRole('dialog', { name: 'Escudo grande' });
  const galeria = ventana.getByRole('region', { name: 'Fotos' });
  await expect(galeria.getByRole('img', { name: 'escudo-frente.jpg' })).toBeVisible();
  // Viendo la ficha no se añade ni se borra
  await expect(galeria.getByText('Añadir fotos')).toHaveCount(0);
  await expect(galeria.getByRole('button', { name: /^Borrar foto/ })).toHaveCount(0);
  await galeria.getByRole('button', { name: 'Ampliar foto escudo-frente.jpg' }).click();
  const visor = page.getByRole('dialog', { name: 'Foto ampliada' });
  await expect(visor.getByRole('img', { name: 'escudo-frente.jpg' })).toBeVisible();
  await visor.getByRole('button', { name: 'Cerrar' }).click();
  await expect(visor).toBeHidden();

  await ventana.getByRole('button', { name: 'Editar', exact: true }).click();
  const edicion = page
    .getByRole('dialog', { name: 'Editar artículo' })
    .getByRole('region', { name: 'Fotos' });
  await edicion.getByLabel('Añadir fotos').setInputFiles([
    { name: 'escudo-dorso.png', mimeType: 'image/png', buffer: PNG },
    { name: 'escudo-detalle.png', mimeType: 'image/png', buffer: PNG },
  ]);
  await expect(edicion.getByRole('img')).toHaveCount(3);
  expect(subidas.sort()).toEqual(['escudo-detalle.png', 'escudo-dorso.png']);

  await edicion.getByRole('button', { name: 'Borrar foto escudo-frente.jpg' }).click();
  await edicion
    .getByRole('button', { name: 'Confirmar borrado de la foto escudo-frente.jpg' })
    .click();
  await expect(edicion.getByRole('img')).toHaveCount(2);
  expect(borradas).toEqual([501]);
});

test('unidad con código: muestra las fotos de su artículo sin poder editarlas @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockInventario(page);
  await page.goto('/administracion/material/inventario');
  await page.getByRole('table').getByRole('button', { name: 'TA1', exact: true }).click();
  const galeria = page.getByRole('dialog').getByRole('region', { name: 'Fotos de Tambor' });
  await expect(galeria.getByRole('img', { name: 'tambor.jpg' })).toBeVisible();
  await expect(galeria.getByText('Añadir fotos')).toHaveCount(0);
});
