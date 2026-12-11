import { expect, test } from '@playwright/test';

test('the nation tab lists the six needs', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('needs-table').locator('tbody tr')).toHaveCount(6);
  await expect(page.getByTestId('nation-cost')).toHaveText(/\/wk$/);
});

test('free provision shows in the needs table', async ({ page }) => {
  await page.goto('/?seed=1&freeTransit=1000');
  const transit = page.getByTestId('needs-table').locator('tbody tr').nth(4);
  await expect(transit.locator('td').nth(3)).toHaveText('100.0%');
});

test('needs: the tech coast fifteen years on', async ({ page }) => {
  await page.goto('/?seed=1&tick=780&select=silverbay&overlay=housing');
  await expect(page.getByTestId('region-needs-table')).toBeVisible();
  await expect(page).toHaveScreenshot('needs-silverbay-year16.png');
});
