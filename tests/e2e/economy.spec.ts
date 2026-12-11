import { expect, test } from '@playwright/test';

type Hook = { longDawn: { tab(): string; economy(): { capability: number }; policy(): { pace: number } } };

test('the tabs switch the dashboard', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.getByTestId('tab-economy').click();
  await expect(page.getByTestId('economy-panel')).toBeVisible();
  await expect(page.getByTestId('economy-output')).toHaveText(/B\/wk$/);
  await page.getByTestId('tab-trends').click();
  await expect(page.getByTestId('trend-jobless')).toBeVisible();
  await page.getByTestId('tab-region').click();
  await expect(page.getByTestId('region-panel')).toContainText('Click a region');
  expect(await page.evaluate(() => (window as unknown as Hook).longDawn.tab())).toBe('region');
});

test('policy levers can be set from the address', async ({ page }) => {
  await page.goto('/?seed=1&pace=1500');
  expect(await page.evaluate(() => (window as unknown as Hook).longDawn.policy().pace)).toBe(1500);
});

test('the valley shows twenty years on', async ({ page }) => {
  await page.goto('/?seed=1&tick=1040');
  const jobless = await page.getByTestId('nation-jobless').textContent();
  expect(parseFloat(jobless ?? '0')).toBeGreaterThan(20);
});

test('economy: eighteen years in', async ({ page }) => {
  await page.goto('/?seed=1&tick=936&tab=economy&overlay=automation');
  await expect(page.getByTestId('economy-panel')).toBeVisible();
  await expect(page).toHaveScreenshot('economy-year19.png');
});

test('trends: thirty years in', async ({ page }) => {
  await page.goto('/?seed=1&tick=1560&tab=trends&overlay=trust');
  await expect(page.getByTestId('trend-capability')).toBeVisible();
  await expect(page).toHaveScreenshot('trends-year31.png');
});

test('a funded dividend shows in the economy tab', async ({ page }) => {
  await page.goto('/?seed=1&tick=1560&tab=economy&fundShare=300&dividend=120');
  await expect(page.getByTestId('economy-dividend')).toHaveText('120/wk per adult');
});
