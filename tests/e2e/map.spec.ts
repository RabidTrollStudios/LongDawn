import { expect, test, type Page } from '@playwright/test';

type Hook = {
  longDawn: {
    overlay(): string;
    selected(): string | null;
    regionPoint(id: string): { x: number; y: number };
  };
};

async function clickRegion(page: Page, id: string): Promise<void> {
  const p = await page.evaluate((r) => (window as unknown as Hook).longDawn.regionPoint(r), id);
  await page.mouse.click(p.x, p.y);
}

test('the nation panel shows the whole country', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('nation-population')).toHaveText(/M$/);
  await expect(page.getByTestId('region-panel')).toContainText('Click a region');
});

test('clicking a region opens its panel, Escape closes it', async ({ page }) => {
  await page.goto('/?seed=1');
  await clickRegion(page, 'slate');
  await expect(page.getByTestId('region-name')).toHaveText('Slate Hollow');
  await expect(page.getByTestId('sector-table').locator('tbody tr')).toHaveCount(10);
  expect(await page.evaluate(() => (window as unknown as Hook).longDawn.selected())).toBe('slate');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('region-panel')).toContainText('Click a region');
});

test('clicking the sea clears the selection', async ({ page }) => {
  await page.goto('/?seed=1&select=corvel');
  await expect(page.getByTestId('region-name')).toHaveText('Corvel');
  const box = (await page.getByTestId('map').boundingBox())!;
  await page.mouse.click(box.x + 8, box.y + 8);
  await expect(page.getByTestId('region-panel')).toContainText('Click a region');
});

test('the overlay buttons change what the map shows', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.getByTestId('overlay-jobless').click();
  await expect(page.getByTestId('overlay-jobless')).toHaveClass(/active/);
  expect(await page.evaluate(() => (window as unknown as Hook).longDawn.overlay())).toBe('jobless');
});

test('map: mood with a region selected', async ({ page }) => {
  await page.goto('/?seed=1&select=ironvale');
  await expect(page.getByTestId('region-name')).toHaveText('Ironvale');
  await expect(page).toHaveScreenshot('map-mood-ironvale.png');
});

test('map: joblessness', async ({ page }) => {
  await page.goto('/?seed=1&overlay=jobless');
  await expect(page).toHaveScreenshot('map-jobless.png');
});

test('map: people, twenty years on', async ({ page }) => {
  await page.goto('/?seed=1&overlay=population&tick=1040&select=sunmeadow');
  await expect(page.getByTestId('date')).toHaveText('Year 21, Week 1');
  await expect(page).toHaveScreenshot('map-people-year21.png');
});
