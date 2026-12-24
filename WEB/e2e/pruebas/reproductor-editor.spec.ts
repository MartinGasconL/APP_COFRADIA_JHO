import { expect, Page, test } from '@playwright/test';
import { mockRepertorio, songs } from '../fixtures/repertorio';

const labels = ['Tambor', 'Bombo', 'Bombo · desfase 1', 'Bombo · desfase 2', 'Todos juntos'];

test('todas las pistas admitidas pueden seleccionarse y se conserva una activa @interfaz', async ({
  page,
}) => {
  await mockRepertorio(page);
  await page.goto('/repertorio/1');
  const tracks = page.getByRole('group', { name: 'Pistas', exact: true });
  await expect(tracks.getByRole('button')).toHaveCount(5);
  for (const label of labels)
    await expect(tracks.getByRole('button', { name: label, exact: true })).toBeEnabled();
  // La mezcla completa no se activa junto a las pistas principales por defecto.
  await expect(tracks.getByRole('button', { name: 'Todos juntos', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  for (const label of labels.slice(2)) {
    const button = tracks.getByRole('button', { name: label, exact: true });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }
  for (const label of labels.slice(0, -1))
    await tracks.getByRole('button', { name: label, exact: true }).click();
  const complete = tracks.getByRole('button', { name: 'Todos juntos', exact: true });
  await complete.click();
  await expect(complete).toHaveAttribute('aria-pressed', 'true');
  await expect(tracks.locator('[aria-pressed="true"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Reproducir', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pausar', exact: true })).toBeVisible();
});

for (const [type, label] of [
  ['COMPLETA', 'Todos juntos'],
  ['BOMBO_DESFASE1', 'Bombo · desfase 1'],
] as const) {
  test(`canción con solo ${type}: selección inicial y pistas ausentes @interfaz`, async ({
    page,
  }) => {
    await mockRepertorio(page);
    await page.route(/\/api\/v1\/songs(?:\/1)?$/, (route) => {
      const song = { ...songs[0], tracks: songs[0].tracks.filter((track) => track.type === type) };
      return route.fulfill({
        json: new URL(route.request().url()).pathname.endsWith('/1') ? song : [song],
      });
    });
    await page.goto('/repertorio/1');
    const tracks = page.getByRole('group', { name: 'Pistas', exact: true });
    await expect(tracks.getByRole('button', { name: label, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(tracks.locator('button:disabled')).toHaveCount(4);
    await expect(page.getByRole('button', { name: 'Reproducir', exact: true })).toBeEnabled();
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
    return route.fulfill({ json: { id: 1, ...guardada, tracks: [], sections: [] } });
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
  await expect(page.getByRole('status').filter({ hasText: 'guardada' })).toHaveText(
    'Parte «Llamada de entrada con todos los instrumentos» guardada.',
  );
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
