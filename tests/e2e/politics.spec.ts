import { expect, test, type Page } from '@playwright/test';

type Hook = {
  longDawn: {
    politics(): { seats: number[]; government: number[]; influence: number };
    setInfluence(n: number): void;
    speed(): number;
    tab(): string;
  };
};

const hook = (page: Page) => page.evaluate(() => (window as unknown as Hook).longDawn.politics());

test('the header shows where the movement stands', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('party-status')).toContainText('New Dawn');
  await expect(page.getByTestId('party-status')).toContainText('Opposition');
});

test('the politics tab shows the chamber, parties and government', async ({ page }) => {
  await page.goto('/?seed=1&tab=politics');
  await expect(page.getByTestId('chamber').locator('circle')).toHaveCount(200);
  await expect(page.getByTestId('party-table').locator('tbody tr')).toHaveCount(5);
  await expect(page.getByTestId('government')).toContainText('seats');
  await expect(page.getByTestId('roster').locator('tbody tr')).toHaveCount(6);
});

test('a media push spends influence', async ({ page }) => {
  await page.goto('/?seed=1&tab=politics');
  const before = (await hook(page)).influence;
  await page.getByTestId('act-media').click();
  await expect(page.getByTestId('toast')).toContainText('headlines');
  expect((await hook(page)).influence).toBe(before - 80);
});

test('campaigning needs a region, and works once one is chosen', async ({ page }) => {
  await page.goto('/?seed=1&tab=politics');
  await expect(page.getByTestId('act-campaign')).toBeDisabled();
  await page.goto('/?seed=1&tab=politics&select=slate');
  await expect(page.getByTestId('act-campaign')).toContainText('Slate Hollow');
  await page.getByTestId('act-campaign').click();
  await expect(page.getByTestId('toast')).toContainText('Campaigning in Slate Hollow');
});

test('an action the movement cannot afford is refused', async ({ page }) => {
  await page.goto('/?seed=1&tab=politics');
  await page.evaluate(() => (window as unknown as Hook).longDawn.setInfluence(10));
  await expect(page.getByTestId('act-media')).toBeDisabled();
});

test('the clock pauses on election night and shows the result', async ({ page }) => {
  await page.goto('/?seed=1&tick=205&speed=4');
  await expect.poll(() => page.evaluate(() => (window as unknown as Hook).longDawn.speed()), { timeout: 15000 }).toBe(0);
  expect(await page.evaluate(() => (window as unknown as Hook).longDawn.tab())).toBe('politics');
  await page.getByTestId('tab-news').click();
  await expect(page.getByTestId('news-panel')).toContainText('Election');
});

test('politics: the chamber twenty years on', async ({ page }) => {
  await page.goto('/?seed=1&tick=1040&tab=politics&overlay=support');
  await expect(page.getByTestId('chamber')).toBeVisible();
  await expect(page).toHaveScreenshot('politics-year21.png');
});
