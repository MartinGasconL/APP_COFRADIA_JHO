import { expect, Page, test } from '@playwright/test';
import { mockRepertorio, songs } from '../fixtures/repertorio';

test('reproductor: sin selector de pistas, velocidad, posición y metrónomo @interfaz', async ({
  page,
}) => {
  await mockRepertorio(page);
  await page.goto('/repertorio/1');
  await expect(page.getByRole('button', { name: /^Pistas/ })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Pistas' })).toHaveCount(0);

  const velocidad = page.getByRole('button', { name: /^Velocidad/ });
  await expect(velocidad).toHaveText('1×');
  for (const rate of ['1,25×', '1,5×', '0,75×', '1×']) {
    await velocidad.click();
    await expect(velocidad).toHaveText(rate);
  }

  await expect(page.getByRole('slider', { name: 'Posición de la canción' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Metrónomo · 90 BPM' })).toBeVisible();
  await expect(page.getByText('Las notas se editan desde Administración.')).toHaveCount(0);
  await expect(page.locator('.part').first().locator('em').first()).toHaveText('Todas las pistas');
  await page.getByRole('button', { name: 'Reproducir', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pausar', exact: true })).toBeVisible();
});

for (const type of ['COMPLETA', 'BOMBO_DESFASE1', 'TAMBOR']) {
  test(`canción con solo ${type}: se puede reproducir @interfaz`, async ({ page }) => {
    await mockRepertorio(page);
    await page.route(/\/api\/v1\/songs(?:\/1)?$/, (route) => {
      const song = { ...songs[0], tracks: songs[0].tracks.filter((track) => track.type === type) };
      return route.fulfill({
        json: new URL(route.request().url()).pathname.endsWith('/1') ? song : [song],
      });
    });
    await page.goto('/repertorio/1');
    await expect(page.getByRole('button', { name: 'Reproducir', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Reproducir', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Pausar', exact: true })).toBeVisible();
  });
}

async function openEditor(page: Page) {
  await mockRepertorio(page);
  await page.goto('/administracion/canciones/1');
  await page.getByRole('button', { name: 'Abrir editor de información' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editor de información', exact: true });
  await expect(dialog.getByRole('textbox', { name: 'Contenido en Markdown' })).toBeFocused();
  return dialog;
}

for (const width of [320, 1440]) {
  test(`editor a ${width}px: foco contenido, confirmación y restauración @interfaz`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const dialog = await openEditor(page);
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Shift+Tab');
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    await dialog.getByRole('textbox', { name: 'Contenido en Markdown' }).fill('Texto sin guardar');
    await page.keyboard.press('Escape');
    const confirm = page.getByRole('alertdialog', { name: 'Cambios sin guardar' });
    await expect(confirm.getByRole('button', { name: 'Seguir editando' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(confirm.getByRole('button', { name: 'Descartar y cerrar' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(dialog.getByRole('textbox', { name: 'Contenido en Markdown' })).toBeFocused();
    await page.keyboard.press('Escape');
    await confirm.getByRole('button', { name: 'Descartar y cerrar' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'Abrir editor de información' })).toBeFocused();
  });
}

test('insertar vídeo contiene el foco y devuelve el control al editor @interfaz', async ({
  page,
}) => {
  const dialog = await openEditor(page);
  const text = dialog.getByRole('textbox', { name: 'Contenido en Markdown' });
  await text.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Vídeo', exact: true }).click();
  const video = page.getByRole('dialog', { name: 'Insertar vídeo', exact: true });
  await expect(
    video.getByRole('textbox', { name: 'Enlace de YouTube o archivo .mp4' }),
  ).toBeFocused();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await video.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(video).toBeHidden();
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
});

test('editor conserva el texto si falla el guardado y permite reintentarlo @interfaz', async ({
  page,
}) => {
  const dialog = await openEditor(page);
  let attempts = 0;
  await page.route('**/api/v1/songs/1', async (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    attempts++;
    return attempts === 1
      ? route.fulfill({ status: 500, json: { message: 'Fallo simulado' } })
      : route.fulfill({ json: { ...songs[0], ...route.request().postDataJSON() } });
  });
  const text = dialog.getByRole('textbox', { name: 'Contenido en Markdown' });
  await text.fill('## Información de prueba');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Fallo simulado');
  await expect(text).toHaveValue('## Información de prueba');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Guardado', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('.info-peek')).toContainText('Información de prueba');
});

test('vista previa sanea HTML y renderiza diagramas válidos e inválidos @interfaz', async ({
  page,
}) => {
  const dialog = await openEditor(page);
  const text = dialog.getByRole('textbox', { name: 'Contenido en Markdown' });
  await text.fill(
    '<img src="invalid" onerror="window.reviewXss=true">\n\n<script>window.reviewXss=true</script>\n\n```mermaid\nflowchart LR\n A[Entrada] --> B[Final]\n```',
  );
  await expect(dialog.locator('.md-mermaid.is-ready svg')).toBeVisible({ timeout: 20000 });
  await expect(dialog.locator('.md-doc script, .md-doc [onerror]')).toHaveCount(0);
  expect(
    await page.evaluate(() => (window as unknown as { reviewXss?: boolean }).reviewXss),
  ).toBeUndefined();
  await text.fill('```mermaid\nnot-a-valid-diagram\n```');
  await expect(dialog.locator('.md-mermaid.is-error')).toContainText('revisa su sintaxis');
});

test('parte: quién toca cada fragmento, cursor de reproducción y segundos con decimales @interfaz', async ({
  page,
}) => {
  await mockRepertorio(page);
  let guardada: any = null;
  await page.route(/\/api\/v1\/songs\/1$/, (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    guardada = route.request().postDataJSON();
    return route.fulfill({ json: { ...songs[0], ...guardada, id: 1, tracks: songs[0].tracks } });
  });
  await page.goto('/administracion/canciones/1');
  await page
    .getByRole('button', { name: 'Editar Llamada de entrada con todos los instrumentos' })
    .first()
    .click();
  const dialog = page.getByRole('dialog', { name: 'Editar parte', exact: true });
  await expect(dialog.getByRole('button', { name: 'Reproducir solo esta pista' })).toBeEnabled();

  const tambores = dialog.getByRole('checkbox', { name: 'Jefe de tambores' });
  const bombos = dialog.getByRole('checkbox', { name: 'Jefe de bombos' });
  await expect(tambores).not.toBeChecked();
  await tambores.check();
  await bombos.check();
  await expect(tambores).toBeChecked();
  await expect(bombos).toBeChecked();

  await dialog.getByRole('spinbutton', { name: 'Final' }).fill('12.75');
  await dialog.getByRole('spinbutton', { name: 'Final' }).press('Tab');
  await expect(dialog.getByText('00:00 — 00:12,75')).toBeVisible();

  const cursor = dialog.getByRole('slider', { name: 'Posición de la reproducción' });
  await cursor.focus();
  for (let i = 0; i < 5; i++) await cursor.press('Shift+ArrowRight');
  await expect(dialog.locator('.range-cursor')).toHaveText('Reproducción 00:00,5 / 03:00');
  await expect(
    dialog.getByRole('button', { name: 'Continuar esta pista desde el cursor' }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Poner el inicio aquí' }).click();
  await expect(dialog.getByRole('spinbutton', { name: 'Inicio' })).toHaveValue('0.5');

  await dialog.locator('.copy-from').getByRole('button', { name: 'Bombo', exact: true }).click();
  await expect(dialog.getByRole('spinbutton', { name: 'Final' })).toHaveValue('30');
  await dialog.getByRole('button', { name: 'Poner el inicio aquí' }).click();
  await dialog.getByRole('spinbutton', { name: 'Final' }).fill('12.75');
  await dialog.getByRole('spinbutton', { name: 'Final' }).press('Tab');

  await dialog
    .locator('.part-track-tabs')
    .getByRole('button', { name: /^Todos/ })
    .click();
  await expect(dialog.getByText('Todos juntos — toca en esta parte')).toBeVisible();
  await dialog.getByRole('checkbox', { name: 'Jefe de bombos' }).check();

  await dialog.getByRole('button', { name: 'Guardar parte', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Guardado' })).toHaveText('Guardado');
  expect(guardada).not.toBeNull();
  const pistas = guardada.sections.find(
    (s: any) => s.title === 'Llamada de entrada con todos los instrumentos',
  ).tracks;
  expect(pistas.find((t: any) => t.type === 'TAMBOR')).toMatchObject({
    startSeconds: 0.5,
    endSeconds: 12.75,
    jefeTambores: true,
    jefeBombos: true,
  });
  expect(pistas.find((t: any) => t.type === 'COMPLETA')).toMatchObject({
    jefeTambores: false,
    jefeBombos: true,
  });
});

test('parte: si no se puede guardar, la ventana sigue abierta con el aviso @interfaz', async ({
  page,
}) => {
  await mockRepertorio(page);
  await page.goto('/administracion/canciones/1');
  await page
    .getByRole('button', { name: 'Editar Llamada de entrada con todos los instrumentos' })
    .first()
    .click();
  const dialog = page.getByRole('dialog', { name: 'Editar parte', exact: true });
  await dialog.getByRole('textbox', { name: 'Título' }).fill('Llamada nueva');
  await dialog.getByRole('button', { name: 'Guardar parte', exact: true }).click();
  await expect(dialog.getByText(/^No se pudo guardar la parte/)).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Título' })).toHaveValue('Llamada nueva');
});

test('canción en el móvil: el reproductor ocupa el sitio de la barra de accesos @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockRepertorio(page);
  await page.goto('/repertorio');
  await expect(page.getByRole('group', { name: 'Accesos principales' })).toBeVisible();
  await page.goto('/repertorio/1');
  await expect(page.getByRole('group', { name: 'Accesos principales' })).toHaveCount(0);
  const reproductor = page.getByRole('region', { name: 'Reproductor' });
  await expect(reproductor).toHaveCSS('position', 'fixed');
  const caja = (await reproductor.boundingBox())!;
  expect(caja.y + caja.height).toBeGreaterThan(844 - 40);
});

test('editor de canción: los datos generales se guardan solos @interfaz', async ({ page }) => {
  await mockRepertorio(page);
  const enviadas: any[] = [];
  await page.route(/\/api\/v1\/songs\/1$/, (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    const body = route.request().postDataJSON();
    enviadas.push(body);
    return route.fulfill({ json: { ...songs[0], ...body, id: 1, tracks: songs[0].tracks } });
  });
  await page.goto('/administracion/canciones/1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs[0].title);
  await expect(page.getByRole('button', { name: 'Guardar canción' })).toHaveCount(0);
  await expect(page.locator('.field-static')).toHaveText('Duración: 03:00 (según el audio)');
  await expect(page.getByLabel('Duración (segundos)')).toHaveCount(0);

  const titulo = page.getByLabel('Título');
  await titulo.fill('Marcha nueva');
  await titulo.blur();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado' })).toHaveText('Guardado');
  expect(enviadas.at(-1)).toMatchObject({ title: 'Marcha nueva' });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Marcha nueva');

  await titulo.fill('');
  await titulo.blur();
  await expect(page.getByRole('alert')).toHaveText('El título no puede quedar vacío.');
  expect(enviadas).toHaveLength(1);
});

test('listas de canciones y borrado desde el editor @interfaz', async ({ page }) => {
  await mockRepertorio(page);
  await page.goto('/administracion/canciones');
  await expect(page.getByRole('heading', { name: 'Canciones', level: 1 })).toBeVisible();
  await expect(page.getByText('3 canciones', { exact: true })).toBeVisible();
  await expect(page.getByTitle('Quitar del repertorio')).toHaveCount(0);
  await expect(page.getByText('Editar ›')).toHaveCount(0);
  await expect(page.locator('.song-status em')).toHaveText(['Publicada', 'Publicada', 'Publicada']);
  await expect(page.getByText('90 BPM')).toHaveCount(0);
  await page.goto('/administracion/estudio');
  await expect(page.getByText('1 borrador', { exact: true })).toBeVisible();
  await expect(page.locator('.song-status em')).toHaveText(['Borrador']);

  let borrada = false;
  await page.route(/\/api\/v1\/songs\/1$/, (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback();
    borrada = true;
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto('/administracion/canciones/1');
  await page.getByRole('button', { name: 'Quitar del repertorio' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  expect(borrada).toBe(false);
  await page.getByRole('button', { name: 'Quitar del repertorio' }).click();
  await page.getByRole('button', { name: 'Sí, quitar' }).click();
  await expect(page).toHaveURL(/\/administracion\/canciones$/);
  expect(borrada).toBe(true);
});

test('editor del Estudio: publicar, opciones visibles y etiquetas completas @interfaz', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockRepertorio(page);
  let enviada: any = null;
  await page.route(/\/api\/v1\/songs\/4$/, (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    enviada = route.request().postDataJSON();
    return route.fulfill({ json: { ...songs[3], ...enviada, id: 4, tracks: songs[3].tracks } });
  });
  await page.goto('/administracion/estudio/4');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(songs[3].title);
  await expect(page.getByText('Mantener como borrador')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Metrónomo' })).toBeVisible();
  await expect(page.locator('.graph-label').first().locator('em').first()).toHaveText(
    'Todas las pistas',
  );
  await expect(page.getByText('Preg.', { exact: true })).toHaveCount(0);

  await page
    .getByRole('button', { name: /^Opciones de Llamada/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Editar parte', exact: true })).toBeVisible();
  await page.locator('.ctx-backdrop').dispatchEvent('pointerdown');

  await page.getByRole('button', { name: 'Publicar' }).click();
  await expect(page).toHaveURL(/\/administracion\/canciones$/);
  expect(enviada).toMatchObject({ draft: false });
});

test('parte del Estudio: jefes, decimales y recorte con cursor @interfaz', async ({ page }) => {
  await mockRepertorio(page);
  let enviada: any = null;
  await page.route(/\/api\/v1\/songs\/4$/, (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    enviada = route.request().postDataJSON();
    return route.fulfill({ json: { ...songs[3], ...enviada, id: 4, tracks: songs[3].tracks } });
  });
  await page.goto('/administracion/estudio/4/parte/1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Pregunta de tambores y respuesta de los bombos en dos grupos',
  );
  await expect(page.getByRole('heading', { name: 'Resumen' })).toHaveCount(0);
  await expect(page.getByText(/zona azul/)).toHaveCount(0);
  await expect(page.getByText('Recorte 00:00 – 00:01 (1 s)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Poner el inicio aquí' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Escuchar el recorte' })).toBeEnabled();

  await page.getByLabel('Inicio (segundos)').fill('30.25');
  await page.getByLabel('Inicio (segundos)').blur();
  await page.getByLabel('Jefe de tambores').check();
  await page.getByRole('button', { name: 'Guardar parte' }).click();
  await expect(page).toHaveURL(/\/administracion\/estudio\/4$/);

  const parte = enviada.sections.filter((s: any) => !s.branchKey)[1];
  expect(parte.startSeconds).toBe(30.25);
  const todos = parte.tracks.find((t: any) => t.type === 'COMPLETA');
  expect(todos).toMatchObject({ jefeTambores: true, jefeBombos: false });
});
