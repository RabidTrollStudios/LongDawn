import { expect, test } from '@playwright/test';

type Hook = { longDawn: { tick(): number; speed(): number } };

test('opens paused on the first week', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('date')).toHaveText('Year 1, Week 1');
  expect(await page.evaluate(() => (window as unknown as Hook).longDawn.speed())).toBe(0);
});

test('a URL moment opens at that tick', async ({ page }) => {
  await page.goto('/?seed=1&tick=60');
  await expect(page.getByTestId('date')).toHaveText('Year 2, Week 9');
});

test('the speed buttons run and pause the clock', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.getByTestId('speed-4').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as Hook).longDawn.tick()), { timeout: 5000 }).toBeGreaterThan(0);
  await page.getByTestId('pause').click();
  const t = await page.evaluate(() => (window as unknown as Hook).longDawn.tick());
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as Hook).longDawn.tick())).toBe(t);
});

test('layout', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page).toHaveScreenshot('shell.png');
});
