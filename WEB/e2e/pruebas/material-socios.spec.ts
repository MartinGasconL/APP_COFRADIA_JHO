import { test, expect, Page } from '@playwright/test';

async function mockAdmin(page: Page) {
  const data: Record<string, any[]> = {
    'catalogos/tipos-socio': [
      { id: 1, nombre: 'vela' },
      { id: 2, nombre: 'toque' },
    ],
    'catalogos/instrumentos': [
      { id: 1, nombre: 'Bombo', permiteDesfase: true },
      { id: 2, nombre: 'Tambor', permiteDesfase: false },
    ],
    temporadas: [{ id: 1, anio: 2026, actual: true }],
    'catalogos/comercios': [],
    'catalogos/ubicaciones': [
      { id: 1, nombre: 'Rebeca' },
      { id: 2, nombre: 'Martín' },
    ],
    socios: [
      {
        numeroSocio: 1,
        nombre: 'Ana',
        apellidos: 'Pérez',
        email: '',
        direccion: '',
        tipoSocio: 'toque',
        estado: 'activo',
        fechaAlta: '2026-11-01',
        fechaFirma: null,
        junta: false,
        notas: '',
        asignaciones: [],
      },
    ],
    articulos: [
      {
        id: 1,
        nombre: 'Tambor',
        prefijo: 'T',
        requiereFianza: true,
        grupoEdad: 'Adulto',
        estado: 'disponible',
        conCodigo: true,
      },
      {
        id: 2,
        nombre: 'Cíngulo',
        prefijo: 'Cin',
        requiereFianza: false,
        grupoEdad: 'Infantil',
        estado: 'roto',
        conCodigo: true,
      },
      {
        id: 3,
        nombre: 'Correa',
        prefijo: 'CT',
        requiereFianza: false,
        grupoEdad: null,
        estado: 'disponible',
        conCodigo: false,
      },
    ],
    materiales: [
      {
        id: 1,
        identificador: 'TA1',
        articuloId: 1,
        grupoEdad: 'Adulto',
        talla: '',
        estado: 'disponible',
        ubicacion: 'Rebeca',
        notas: '',
        prestado: false,
      },
      {
        id: 2,
        identificador: 'CinI1',
        articuloId: 2,
        grupoEdad: 'Infantil',
        talla: '',
        estado: 'roto',
        ubicacion: '',
        notas: '',
        prestado: false,
      },
    ],
    prestamos: [
      {
        id: 1,
        socioId: 1,
        temporadaId: 1,
        fechaPrestamo: null,
        estado: 'reservado',
        fianzaImporte: 20,
        fianzaPagada: false,
        fianzaDevuelta: false,
        justificanteFirmado: false,
        notas: '',
        lineas: [{ materialId: 1, fechaPrestamo: null, fechaDevolucion: null }],
      },
    ],
    adjuntos: [],
    songs: [],
  };
  const stock: Record<number, number> = { 1: 5, 2: 2 };
  await page.route('**/api/v1/**', async (route) => {
    // Sesión de administrador: la API real exige login (GET /auth/me al arrancar la app).
    if (new URL(route.request().url()).pathname.endsWith('/auth/me')) {
      return route.fulfill({ json: { username: 'admin', role: 'ADMIN' } });
    }
    const path = new URL(route.request().url()).pathname.replace('/api/v1/', '');
    const parts = path.split('/');
    const [kind, id, sub] =
      parts[0] === 'catalogos' ? [parts.slice(0, 2).join('/'), parts[2], undefined] : parts;
    const method = route.request().method();
    if (path === 'administracion/config') return route.fulfill({ json: { fianzaPorPieza: 20 } });
    const unidad = path.match(/^inventario\/unidades\/(\d+)$/);
    if (unidad) {
      const u = data['materiales'].find((m) => m.id === +unidad[1]);
      const ar = data['articulos'].find((a) => a.id === u.articuloId);
      return route.fulfill({
        json: {
          unidad: u,
          articulo: ar.nombre,
          eventos: [
            {
              fecha: '2026-01-10',
              tipo: 'ALTA',
              cantidad: 1,
              importeUnitario: null,
              importeTotal: null,
              contraparte: null,
              pieza: u.identificador,
              prestamoId: null,
              notas: 'Alta de ' + u.identificador,
              movimientoId: null,
              registradoPor: 'admin',
            },
          ],
        },
      });
    }
    const ficha = path.match(/^inventario\/articulos\/(\d+)$/);
    if (ficha) {
      const ar = data['articulos'].find((x) => x.id === +ficha[1]);
      const piezas = data['materiales'].filter((m) => m.articuloId === ar.id).length;
      return route.fulfill({
        json: {
          articulo: { ...ar, existencias: 0, piezas, piezasPrestadas: 0, ultimoMovimiento: null },
          totalCompras: 0,
          totalVentas: 0,
          eventos: [],
        },
      });
    }
    if (path === 'inventario/articulos') {
      return route.fulfill({
        json: data['articulos'].map((ar) => ({
          ...ar,
          existencias: stock[ar.id] ?? 0,
          piezas: data['materiales'].filter((m) => m.articuloId === ar.id).length,
          piezasPrestadas: 0,
          ultimoMovimiento: null,
        })),
      });
    }
    if (sub === 'adjuntos') {
      if (method === 'POST') {
        const a = { id: 1, nombre: 'ficha.pdf', tipo: 'application/pdf' };
        data['adjuntos'].push(a);
        return route.fulfill({ status: 201, json: a });
      }
      return route.fulfill({ json: data['adjuntos'] });
    }
    if (!data[kind]) return route.fulfill({ status: 404, json: { detail: 'No encontrado' } });
    const key = kind === 'socios' ? 'numeroSocio' : 'id';
    if (method === 'GET')
      return route.fulfill({ json: id ? data[kind].find((r) => r[key] === +id) : data[kind] });
    if (method === 'DELETE') {
      data[kind] = data[kind].filter((r) => r[key] !== +id);
      return route.fulfill({ status: 204 });
    }
    const body = route.request().postDataJSON();
    body[key] = id ? +id : Math.max(0, ...data[kind].map((r) => r[key])) + 1;
    if (kind === 'materiales' && !body.identificador) body.identificador = 'TA3';
    if (kind === 'prestamos')
      body.estado = body.lineas.every((l: any) => l.fechaDevolucion)
        ? 'devuelto'
        : body.lineas.some((l: any) => l.fechaPrestamo || body.fechaPrestamo)
          ? 'en curso'
          : 'reservado';
    data[kind] = [...data[kind].filter((r) => r[key] !== body[key]), body];
    return route.fulfill({ status: method === 'POST' ? 201 : 200, json: body });
  });
}

test.beforeEach(async ({ page }) => mockAdmin(page));

test('Socios: alta, temporada, edición, adjunto y baja @interfaz', async ({ page }) => {
  await page.goto('/administracion/socios');
  await page.getByRole('link', { name: 'Nuevo socio', exact: true }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Prueba');
  await page.getByRole('button', { name: 'Añadir temporada' }).click();
  await page.getByRole('combobox', { name: 'Instrumento', exact: true }).selectOption('Bombo');
  await page.getByRole('combobox', { name: 'Desfase', exact: true }).selectOption('A');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page).toHaveURL(/socios\/2$/);
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Prueba');
  await page.getByLabel('Subir archivo', { exact: true }).setInputFiles({
    name: 'ficha.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  });
  await expect(page.getByRole('link', { name: '📎 ficha.pdf' })).toBeVisible();
  await page.getByLabel('Apellidos', { exact: true }).fill('García');
  const junta = page.getByRole('checkbox', { name: 'Miembro de la junta' });
  await expect(junta).not.toBeChecked();
  await junta.check();
  const edicion = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/socios/2'));
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  expect((await edicion).postDataJSON()).toMatchObject({ apellidos: 'García', junta: true });
  await expect(page.getByRole('status')).toHaveText('Cambios guardados');
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Dar de baja y ocultar socio' }).click();
  await expect(page).toHaveURL(/administracion\/socios$/);
  await expect(page.getByRole('link', { name: 'Prueba García' })).toHaveCount(0);
});

test('Inventario: unidades con código y artículos por cantidad en una tabla @interfaz', async ({
  page,
}) => {
  await page.goto('/administracion/material/inventario');
  const tabla = page.getByRole('table');
  const filtro = page.getByRole('checkbox', { name: 'Ocultar artículos sin existencias' });
  const combo = (n: string) => page.getByRole('combobox', { name: new RegExp('^' + n) });
  await expect(filtro).toBeChecked();
  await expect(page.getByRole('searchbox', { name: 'Buscar' })).toBeVisible();
  for (const n of ['Artículo', 'Grupo', 'Estado']) await expect(combo(n)).toBeVisible();
  // Unidades con código: una fila cada una
  await expect(tabla.getByRole('button', { name: 'TA1', exact: true })).toBeVisible();
  await expect(tabla.getByRole('button', { name: 'CinI1', exact: true })).toBeVisible();
  // Cada unidad con código es una fila con existencias 1
  await expect(
    tabla
      .getByRole('row')
      .filter({ has: page.getByRole('button', { name: 'TA1', exact: true }) })
      .getByRole('cell')
      .nth(4), // Código, Artículo, Grupo, Ubicación, Existencias
  ).toHaveText('1');
  // Artículo por cantidad sin existencias: oculto hasta desmarcar la casilla
  await expect(tabla.getByRole('button', { name: 'Correa', exact: true })).toHaveCount(0);
  await filtro.uncheck();
  await expect(tabla.getByRole('button', { name: 'Correa', exact: true })).toBeVisible();
  await filtro.check();
  await combo('Grupo').selectOption('Infantil');
  await expect(tabla.getByRole('button', { name: 'TA1', exact: true })).toHaveCount(0);
  await combo('Grupo').selectOption('');
  await combo('Estado').selectOption('roto');
  await expect(tabla.getByRole('button', { name: 'CinI1', exact: true })).toBeVisible();
  await expect(tabla.getByRole('button', { name: 'TA1', exact: true })).toHaveCount(0);
  await combo('Estado').selectOption('');
  await combo('Artículo').selectOption({ label: 'Tambor' });
  await expect(tabla.getByRole('button', { name: 'CinI1', exact: true })).toHaveCount(0);
  await combo('Artículo').selectOption({ label: 'Todos' });
  await page.getByRole('searchbox', { name: 'Buscar' }).fill('cini');
  await expect(tabla.getByRole('button', { name: 'TA1', exact: true })).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Buscar' }).fill('');
  await expect(tabla.getByRole('button', { name: 'Editar TA1 (Tambor)' })).toBeVisible();
  await expect(tabla.getByRole('button', { name: 'Borrar TA1 (Tambor)' })).toBeVisible();

  // Unidad: ventana de solo lectura con histórico; Editar vuelve editables los datos
  const ventana = page.getByRole('dialog');
  await tabla.getByRole('button', { name: 'TA1', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'TA1' })).toBeVisible();
  await expect(ventana.getByRole('textbox')).toHaveCount(0);
  await expect(ventana.getByText('Alta en el inventario')).toBeVisible();
  await ventana.getByRole('button', { name: 'Editar', exact: true }).click();
  await expect(ventana.getByLabel('Código', { exact: true })).toHaveValue('TA1');
  await ventana.getByLabel('Talla', { exact: true }).fill('M');
  await ventana.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'TA1' })).toBeVisible();
  await expect(ventana.getByRole('textbox')).toHaveCount(0);
  await expect(ventana.getByText('M', { exact: true })).toBeVisible();
  // Desde la unidad se llega a la ficha de su artículo
  await ventana.getByRole('button', { name: 'Ver artículo' }).click();
  await expect(page.getByRole('dialog', { name: 'Tambor' })).toBeVisible();
  await expect(ventana.getByText(/Por código/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ventana).toBeHidden();
  // El lápiz abre directamente en edición
  await tabla.getByRole('button', { name: 'Editar CinI1 (Cíngulo)' }).click();
  await expect(ventana.getByLabel('Código', { exact: true })).toHaveValue('CinI1');
  await page.keyboard.press('Escape');

  // Nuevo: elegir unidad con código o artículo
  await page.getByRole('button', { name: 'Nuevo', exact: true }).click();
  await ventana.getByRole('button', { name: /Unidad con código/ }).click();
  await ventana.getByRole('combobox', { name: /^Artículo/ }).selectOption({ label: 'Tambor' });
  await ventana.getByRole('button', { name: 'Crear unidad' }).click();
  await expect(page.getByRole('dialog', { name: 'TA3' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Nuevo', exact: true }).click();
  await ventana.getByRole('button', { name: /^Artículo/ }).click();
  await ventana.getByLabel('Nombre', { exact: true }).fill('Escudo');
  await ventana.getByLabel('Prefijo', { exact: true }).fill('E');
  await ventana.getByRole('button', { name: 'Crear artículo' }).click();
  await expect(page.getByRole('dialog', { name: 'Escudo' })).toBeVisible();
});

test('Error del servidor se muestra y conserva el formulario @interfaz', async ({ page }) => {
  await page.goto('/administracion/material/prestamos/1');
  await page.route('**/api/v1/prestamos/1', (r) =>
    r.request().method() === 'PUT'
      ? r.fulfill({
          status: 409,
          json: { detail: 'La pieza TA1 ya está en otro préstamo en curso' },
        })
      : r.fallback(),
  );
  await page.getByLabel('Notas', { exact: true }).fill('Se lleva dos palos');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('ya está en otro préstamo');
  await expect(page.getByLabel('Notas', { exact: true })).toHaveValue('Se lleva dos palos');
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`Material y socios sin desbordamiento a ${width}px @interfaz`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      'socios',
      'socios/nuevo',
      'material/inventario',
      'material/inventario/nuevo',
      'configuracion/catalogo',
      'material/prestamos/1',
    ]) {
      await page.goto('/administracion/' + path);
      await expect(page.locator('.admin-workspace h1')).toBeVisible();
      await expect(page.getByText('Cargando…', { exact: true })).toHaveCount(0);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      ).toBeTruthy();
    }
    await page.screenshot({ path: `test-results/material-${width}.png`, fullPage: true });
  });
}

test('Configuración: catálogos y opciones disponibles en formularios @interfaz', async ({
  page,
}) => {
  await page.goto('/administracion/material/inventario');
  await page.getByRole('link', { name: 'Catálogo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Catálogo', exact: true })).toBeVisible();
  for (const [section, name] of [
    ['Tipos de inventario', 'Capa'],
    ['Tipos de socios', 'Colaborador'],
    ['Instrumentos', 'Timbal'],
    ['Ubicaciones', 'Local de ensayo'],
    ['Comercios', 'Percusión Aragón'],
  ]) {
    const region = page.getByRole('region', { name: section, exact: true });
    await region.getByRole('textbox', { name: 'Nombre', exact: true }).fill(name);
    if (section === 'Tipos de inventario')
      await region.getByRole('textbox', { name: 'Prefijo', exact: true }).fill('C');
    await region.getByRole('button', { name: 'Guardar opción', exact: true }).click();
    await expect(region.getByRole('button', { name: 'Editar ' + name, exact: true })).toBeVisible();
  }
  const locations = page.getByRole('region', { name: 'Ubicaciones', exact: true });
  await locations.getByRole('button', { name: 'Editar Local de ensayo', exact: true }).click();
  await locations.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Sede');
  await locations.getByRole('button', { name: 'Guardar opción', exact: true }).click();
  await expect(locations.getByRole('button', { name: 'Editar Sede', exact: true })).toBeVisible();
  await page.goto('/administracion/material/inventario/nuevo');
  await page
    .getByRole('combobox', { name: 'Artículo', exact: true })
    .selectOption({ label: 'Capa' });
  await page
    .getByRole('combobox', { name: 'Ubicación / Quién lo guarda', exact: true })
    .selectOption('Sede');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page).toHaveURL(/inventario\/3$/);
  await expect(
    page.getByRole('combobox', { name: 'Ubicación / Quién lo guarda', exact: true }),
  ).toHaveValue('Sede');
  await page.goto('/administracion/socios/nuevo');
  await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Eva');
  await page
    .getByRole('combobox', { name: 'Tipo de socio', exact: true })
    .selectOption('Colaborador');
  await page.getByRole('button', { name: 'Añadir temporada' }).click();
  await page.getByRole('combobox', { name: 'Instrumento', exact: true }).selectOption('Timbal');
  await expect(page.getByRole('combobox', { name: 'Desfase', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page).toHaveURL(/socios\/2$/);
  await expect(page.getByRole('combobox', { name: 'Tipo de socio', exact: true })).toHaveValue(
    'Colaborador',
  );
  await page.goto('/administracion/configuracion/catalogo');
  page.on('dialog', (d) => d.accept());
  await locations.getByRole('button', { name: 'Eliminar Martín', exact: true }).click();
  await expect(locations.getByRole('button', { name: 'Eliminar Martín', exact: true })).toHaveCount(
    0,
  );
});

test('Inventario: historial de un artículo, venta y borrado con iconos @interfaz', async ({
  page,
}) => {
  const articulo = {
    id: 77,
    nombre: 'Escudo',
    prefijo: 'E',
    requiereFianza: false,
    grupoEdad: null,
    estado: 'disponible',
    conCodigo: false,
  };
  const eventos: Record<string, unknown>[] = [
    {
      fecha: '2026-01-15',
      tipo: 'COMPRA',
      cantidad: 30,
      importeUnitario: 18.5,
      importeTotal: 555,
      contraparte: 'Bordados del Huerto',
      pieza: null,
      prestamoId: null,
      notas: null,
      movimientoId: 1,
      registradoPor: 'admin',
    },
  ];
  const existencias = () =>
    eventos.reduce(
      (n, e) =>
        n +
        (e['tipo'] === 'COMPRA'
          ? (e['cantidad'] as number)
          : e['tipo'] === 'VENTA'
            ? -(e['cantidad'] as number)
            : 0),
      0,
    );
  const resumen = () => ({
    ...articulo,
    existencias: existencias(),
    piezas: 0,
    piezasPrestadas: 0,
    ultimoMovimiento: '2026-01-15',
  });
  await page.route('**/api/v1/inventario/**', async (route) => {
    const url = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (url.endsWith('/inventario/articulos')) return route.fulfill({ json: [resumen()] });
    if (url.endsWith('/inventario/articulos/77')) {
      return route.fulfill({
        json: {
          articulo: resumen(),
          totalCompras: 555,
          totalVentas: 0,
          eventos: [...eventos].reverse(),
        },
      });
    }
    if (url.endsWith('/movimientos') && method === 'POST') {
      const b = route.request().postDataJSON();
      const e = {
        ...b,
        importeTotal: b.importeUnitario * b.cantidad,
        pieza: null,
        prestamoId: null,
        movimientoId: 2,
        registradoPor: 'admin',
      };
      eventos.push(e);
      return route.fulfill({ status: 201, json: e });
    }
    if (url.endsWith('/movimientos/2') && method === 'DELETE') {
      eventos.splice(1, 1);
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fulfill({ status: 404, json: { detail: 'No encontrado' } });
  });

  await page.goto('/administracion/material/inventario');
  await page.getByRole('table').getByRole('button', { name: 'Escudo', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Escudo' })).toBeVisible();
  await expect(page.getByText('Compra de 30 unidades a 18,50 €')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Borrar movimiento/ })).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Editar', exact: true }).click();

  await page
    .getByRole('radiogroup', { name: 'Tipo de movimiento' })
    .getByText('Venta', { exact: true })
    .click();
  await expect(page.getByRole('radio', { name: 'Venta' })).toBeChecked();
  await page.getByLabel('Cantidad').fill('1');
  await page.getByLabel('Precio por unidad (€)').fill('25');
  await page.getByLabel('Comprador').fill('María Isabel');
  await page.getByRole('button', { name: 'Registrar venta' }).click();
  await expect(page.getByText('Venta de 1 unidad a María Isabel por 25,00 €')).toBeVisible();
  await expect(page.locator('.ap-stats > div').first()).toContainText('29');

  await page.getByRole('button', { name: /^Borrar movimiento: Venta de 1 unidad/ }).click();
  await page.getByRole('button', { name: 'Confirmar borrado del movimiento' }).click();
  await expect(page.getByText('Venta de 1 unidad a María Isabel por 25,00 €')).toHaveCount(0);
  await expect(page.locator('.ap-stats > div').first()).toContainText('30');
});

test('Préstamos: filtros por año y socio, e iconos centrados @interfaz', async ({ page }) => {
  const temporada = {
    id: 2,
    anio: 2027,
    fechaInicio: '2024-09-01',
    fechaFin: '2027-04-30',
    actual: true,
    socios: 2,
    dias: [],
    canciones: [],
  };
  await page.route('**/api/v1/temporadas/**', (r) => r.fulfill({ json: temporada }));
  // Además del préstamo reservado de Ana, uno entregado en 2025 a Bea
  await page.route('**/api/v1/socios', (r) =>
    r.fulfill({
      json: [
        {
          numeroSocio: 1,
          nombre: 'Ana',
          apellidos: 'Pérez',
          estado: 'activo',
          fechaAlta: '2026-11-01',
          asignaciones: [],
        },
        {
          numeroSocio: 2,
          nombre: 'Bea',
          apellidos: 'Gil',
          estado: 'activo',
          fechaAlta: '2025-01-01',
          asignaciones: [],
        },
      ],
    }),
  );
  await page.route('**/api/v1/prestamos', (r) =>
    r.fulfill({
      json: [
        {
          id: 1,
          socioId: 1,
          temporadaId: 2,
          fechaPrestamo: null,
          estado: 'reservado',
          fianzaImporte: 0,
          fianzaPagada: false,
          lineas: [],
        },
        {
          id: 2,
          socioId: 2,
          temporadaId: 2,
          fechaPrestamo: '2025-03-10',
          estado: 'devuelto',
          fianzaImporte: 0,
          fianzaPagada: false,
          lineas: [],
        },
      ],
    }),
  );
  await page.goto('/administracion/temporadas/2/prestamos');
  const prestamo = (n: number) =>
    page.getByRole('link', { name: n === 1 ? 'Ana Pérez' : 'Bea Gil', exact: true });
  await expect(prestamo(1)).toBeVisible();
  await expect(prestamo(2)).toBeVisible();
  await page.getByRole('combobox', { name: /^Año/ }).selectOption('2025');
  await expect(prestamo(1)).toHaveCount(0);
  await expect(prestamo(2)).toBeVisible();
  await page.getByRole('combobox', { name: /^Año/ }).selectOption('sin-entregar');
  await expect(prestamo(1)).toBeVisible();
  await expect(prestamo(2)).toHaveCount(0);
  await page.getByRole('combobox', { name: /^Año/ }).selectOption('');
  await page.getByRole('combobox', { name: /^Socio/ }).selectOption({ label: 'Bea Gil' });
  await expect(prestamo(1)).toHaveCount(0);
  await expect(prestamo(2)).toBeVisible();
  // El buscador encuentra por el nombre de la persona
  await page.getByRole('combobox', { name: /^Socio/ }).selectOption('');
  await page.getByRole('searchbox').fill('bea gil');
  await expect(prestamo(1)).toHaveCount(0);
  await expect(prestamo(2)).toBeVisible();
  // Nada de números internos
  await expect(page.getByRole('table')).not.toContainText('#');
  // El icono de editar (enlace) queda centrado como el de borrar (botón)
  const editar = page.getByRole('link', { name: /^Editar préstamo de Bea Gil/ });
  const caja = (await editar.boundingBox())!;
  const svg = (await editar.locator('svg').boundingBox())!;
  expect(caja.width).toBe(caja.height);
  expect(Math.abs(caja.x + caja.width / 2 - (svg.x + svg.width / 2))).toBeLessThan(1);
});

test('Catálogo: «Editar» lleva al formulario con el nombre a editar @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto('/administracion/configuracion/catalogo');
  const seccion = page.getByRole('region', { name: 'Ubicaciones', exact: true });
  await seccion.getByRole('button', { name: 'Editar Rebeca', exact: true }).click();
  const nombre = seccion.getByLabel('Nombre', { exact: true });
  await expect(nombre).toHaveValue('Rebeca');
  await expect(nombre).toBeFocused();
  await expect(nombre).toBeInViewport();
});

test('Temporada: añadir un socio existente y quitarlo sin borrar su ficha @interfaz', async ({
  page,
}) => {
  const temporada = {
    id: 2,
    anio: 2027,
    fechaInicio: '2026-09-01',
    fechaFin: '2027-04-30',
    actual: true,
    socios: 1,
    dias: [],
    canciones: [],
  };
  await page.route('**/api/v1/temporadas/**', (r) => r.fulfill({ json: temporada }));
  const socios = [
    {
      numeroSocio: 1,
      nombre: 'Ana',
      apellidos: 'Pérez',
      estado: 'activo',
      tipoSocio: 'toque',
      fechaAlta: '2026-11-01',
      asignaciones: [] as { temporada: number; instrumento: string; desfase: string | null }[],
    },
    {
      numeroSocio: 2,
      nombre: 'Bea',
      apellidos: 'Gil',
      estado: 'activo',
      tipoSocio: 'toque',
      fechaAlta: '2025-01-01',
      asignaciones: [{ temporada: 2027, instrumento: 'Tambor', desfase: null }],
    },
  ];
  let borrados = 0;
  await page.route('**/api/v1/socios', (r) => r.fulfill({ json: socios }));
  await page.route('**/api/v1/socios/*/temporadas/*', (r) => {
    const [, id, , anio] = new URL(r.request().url()).pathname.split('/api/v1/')[1].split('/');
    const s = socios.find((x) => x.numeroSocio === +id)!;
    s.asignaciones = s.asignaciones.filter((a) => a.temporada !== +anio);
    if (r.request().method() === 'DELETE') {
      borrados++;
      return r.fulfill({ status: 204 });
    }
    s.asignaciones.push({ temporada: +anio, ...r.request().postDataJSON() });
    return r.fulfill({ json: s });
  });
  await page.goto('/administracion/temporadas/2/socios');
  const fila = (nombre: string) => page.getByRole('link', { name: nombre, exact: true });
  await expect(fila('Bea Gil')).toBeVisible();
  await expect(fila('Ana Pérez')).toHaveCount(0);
  // «Nuevo socio» abre la ficha con la temporada ya puesta
  await expect(page.getByRole('link', { name: 'Nuevo socio' })).toHaveAttribute(
    'href',
    /temporada=2&anio=2027/,
  );

  await page.getByRole('button', { name: 'Añadir socio', exact: true }).click();
  const dialogo = page.getByRole('dialog', { name: 'Añadir socio a la temporada 2027' });
  // Solo se ofrecen los que aún no están
  await expect(dialogo.getByRole('combobox', { name: 'Socio' }).locator('option')).toHaveText([
    'Selecciona un socio',
    'Ana Pérez',
  ]);
  await dialogo.getByRole('combobox', { name: 'Socio' }).selectOption({ label: 'Ana Pérez' });
  await dialogo.getByRole('combobox', { name: 'Instrumento' }).selectOption('Bombo');
  await dialogo.getByRole('combobox', { name: 'Desfase' }).selectOption('A');
  await dialogo.getByRole('button', { name: 'Añadir a la temporada' }).click();
  await expect(dialogo).toBeHidden();
  await expect(fila('Ana Pérez')).toBeVisible();
  await expect(page.getByRole('row', { name: /Ana Pérez/ })).toContainText('Bombo A');

  await page.getByRole('button', { name: 'Quitar a Bea Gil de la temporada' }).click();
  await page.getByRole('button', { name: 'Confirmar quitar a Bea Gil de la temporada' }).click();
  await expect(fila('Bea Gil')).toHaveCount(0);
  expect(borrados).toBe(1);
  // La ficha del socio sigue existiendo
  expect(socios.map((s) => s.numeroSocio)).toEqual([1, 2]);
});
