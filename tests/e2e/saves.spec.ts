import { expect, test, type Page } from '@playwright/test';

type Hook = { longDawn: { tick(): number; hash(): number; speed(): number } };
const tick = (page: Page) => page.evaluate(() => (window as unknown as Hook).longDawn.tick());
const hash = (page: Page) => page.evaluate(() => (window as unknown as Hook).longDawn.hash());

test('a game saved to a slot loads again after a reload', async ({ page }) => {
  await page.goto('/?seed=2&tab=politics');
  await page.getByTestId('act-media').click();
  await page.getByTestId('speed-4').click();
  await expect.poll(() => tick(page), { timeout: 10000 }).toBeGreaterThan(2);
  await page.getByTestId('saves').click();
  await expect(page.getByTestId('saves-card')).toBeVisible();
  await page.getByTestId('save-1').click();
  await expect(page.getByTestId('toast')).toContainText('Saved to slot 1');
  const savedTick = await tick(page);
  const savedHash = await hash(page);
  await page.goto('/?seed=7');
  await page.getByTestId('saves').click();
  await page.getByTestId('load-1').click();
  await expect(page.getByTestId('toast')).toContainText('Loaded');
  expect(await tick(page)).toBe(savedTick);
  expect(await hash(page)).toBe(savedHash);
});

test('a game can be shared as text and opened elsewhere', async ({ page, context }) => {
  await page.goto('/?seed=3&tick=60');
  await page.getByTestId('saves').click();
  const text = await page.getByTestId('save-text').inputValue();
  const h = await hash(page);
  const other = await context.newPage();
  await other.goto('/?seed=1');
  await other.getByTestId('saves').click();
  await other.getByTestId('save-text').fill(text);
  await other.getByTestId('import').click();
  await expect(other.getByTestId('toast')).toContainText('Loaded year 2 of seed 3');
  expect(await hash(other)).toBe(h);
});

test('text that is not a game is refused', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.getByTestId('saves').click();
  await page.getByTestId('save-text').fill('not a save');
  await page.getByTestId('import').click();
  await expect(page.getByTestId('toast')).toContainText('not a saved game');
});

test('the end report has five pages', async ({ page }) => {
  await page.goto('/?seed=1&tick=2080');
  await page.getByTestId('end-regions').click();
  await expect(page.getByTestId('fate-slate')).toBeVisible();
  await page.getByTestId('end-movement').click();
  await expect(page.getByTestId('dawn-leaders').locator('li').first()).toBeVisible();
  await page.getByTestId('end-chronicle').click();
  await expect(page.getByTestId('chronicle')).toContainText('Year 4');
  await page.getByTestId('end-charts').click();
  await expect(page.getByTestId('region-trends').locator('svg')).toHaveCount(7);
});

test('every law says what it changes', async ({ page }) => {
  await page.goto('/?seed=1&tab=laws');
  await expect(page.getByTestId('sets-automation_levy')).toHaveText('tax on profits 32.0%');
  await expect(page.getByTestId('sets-calloway_freight')).toContainText('Port Calloway only');
});

test('report: what became of the regions', async ({ page }) => {
  await page.goto('/?seed=1&tick=2080');
  await page.getByTestId('end-regions').click();
  await expect(page).toHaveScreenshot('report-regions.png');
});

test('report: the chronicle', async ({ page }) => {
  await page.goto('/?seed=1&tick=2080');
  await page.getByTestId('end-chronicle').click();
  await expect(page).toHaveScreenshot('report-chronicle.png');
});

test('saves: the slots', async ({ page }) => {
  await page.goto('/?seed=1&tick=104');
  await page.getByTestId('saves').click();
  await page.getByTestId('save-2').click();
  await expect(page.getByTestId('saves-card')).toContainText('Seed 1, year 3');
  await expect(page.getByTestId('saves-card')).toHaveScreenshot('saves-card.png', { mask: [page.locator('.slot-info small'), page.getByTestId('save-text')] });
});
