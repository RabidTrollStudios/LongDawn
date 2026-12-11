import { expect, test, type Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

type Hook = { longDawn: { intro(): string | null; speed(): number; tab(): string; tick(): number } };
const card = (page: Page) => page.evaluate(() => (window as unknown as Hook).longDawn.intro());

test('a new game opens with the welcome card', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('intro-card')).toContainText('The long dawn begins');
  await page.getByTestId('intro-ok').click();
  await expect(page.getByTestId('intro-card')).toHaveCount(0);
});

test('the next card pauses the clock when it arrives', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.getByTestId('intro-ok').click();
  await page.getByTestId('speed-4').click();
  await expect.poll(() => card(page), { timeout: 30000 }).toBe('map');
  expect(await page.evaluate(() => (window as unknown as Hook).longDawn.speed())).toBe(0);
});

test('"Show me" opens the tab the card is about', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.getByTestId('intro-ok').click();
  await page.getByTestId('speed-4').click();
  await expect(page.getByTestId('intro-show')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('intro-show').click();
  expect(await page.evaluate(() => (window as unknown as Hook).longDawn.tab())).toBe('region');
});

test('"No more tips" turns them off, and it is remembered', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.getByTestId('intro-off').click();
  await page.reload();
  await expect(page.getByTestId('date')).toHaveText('Year 1, Week 1');
  expect(await card(page)).toBeNull();
});

test('a game opened partway through skips what is already under way', async ({ page }) => {
  await page.goto('/?seed=1&tick=1040');
  await expect(page.getByTestId('date')).toHaveText('Year 21, Week 1');
  expect(await card(page)).toBeNull();
});

test('intro: the welcome card', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('intro-card')).toBeVisible();
  await expect(page).toHaveScreenshot('intro-welcome.png');
});
