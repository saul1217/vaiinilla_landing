import { COURTS_SLUG, SCREENS, THEMES, VIEWPORTS, expect, gotoReady, imagenesFijas, signIn, soloTiendaDeCi, test } from './support';

// Las capturas no dependen de dónde viven las fotos de develop.
test.beforeEach(async ({ prepared: page }) => {
  await imagenesFijas(page);
});

for (const theme of THEMES) {
  for (const vp of VIEWPORTS) {
    test.describe(`capturas ${theme} ${vp.name}`, () => {
      test.use({ colorScheme: theme, viewport: { width: vp.width, height: vp.height } });

      for (const screen of SCREENS) {
        test(screen.key, async ({ prepared: page, apiProblems }) => {
          if (screen.auth) await signIn(page);
          if (screen.key === 'pedir') await soloTiendaDeCi(page);
          await gotoReady(page, screen.path, apiProblems, screen.ready, { live: screen.live });
          await expect(page).toHaveScreenshot(`${screen.key}-${theme}-${vp.name}.png`, { fullPage: true });
        });
      }

      test('canchas con día seleccionado y apartado', async ({ prepared: page, apiProblems }) => {
        // Sin horarios libres (cancha sin precio en la tienda de CI) la corrida queda bloqueada.
        const libre = '.alumno-res__hours button:not([disabled])';
        await gotoReady(page, `/e/${COURTS_SLUG}/canchas`, apiProblems, libre);
        await page.locator(libre).first().click();
        await expect(page).toHaveScreenshot(`canchas-apartado-${theme}-${vp.name}.png`, { fullPage: true });
      });

      test('mis reservas', async ({ prepared: page, apiProblems }) => {
        await signIn(page);
        await gotoReady(page, `/e/${COURTS_SLUG}/canchas`, apiProblems, '.alumno-res__mine');
        await expect(page.locator('.alumno-res__mine')).toHaveScreenshot(`mis-reservas-${theme}-${vp.name}.png`);
      });
    });
  }
}
