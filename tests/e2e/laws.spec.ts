import { expect, test, type Page } from '@playwright/test';

type Hook = {
  longDawn: {
    setInfluence(n: number): void;
    takePower(): void;
    crisis(i: number): void;
    pending(): unknown;
    speed(): number;
    verdict(): { ending: string } | null;
    tick(): number;
  };
};
const ld = (page: Page) => page.evaluate.bind(page);

test('the laws tab lists the catalog with the advisor', async ({ page }) => {
  await page.goto('/?seed=1&tab=laws');
  await expect(page.getByTestId('advisor')).toContainText('Meridian');
  expect(await page.locator('.law').count()).toBeGreaterThan(28);
  await expect(page.getByTestId('law-citizens_dividend')).toContainText('Needs');
});

test('asking the advisor shows a forecast', async ({ page }) => {
  await page.goto('/?seed=1&tab=laws');
  await page.getByTestId('ask-food_guarantee').click();
  await expect(page.getByTestId('forecast-food_guarantee')).toContainText('mood');
});

test('a government bill passes and shows as law', async ({ page }) => {
  await page.goto('/?seed=1&tab=laws');
  await ld(page)(() => {
    (window as unknown as Hook).longDawn.takePower();
    (window as unknown as Hook).longDawn.setInfluence(999);
  });
  await page.getByTestId('propose-dividend_fund').click();
  await expect(page.getByTestId('toast')).toContainText('passes');
  await expect(page.getByTestId('law-dividend_fund')).toContainText('In 52w');
});

test('a governed region can pilot a law', async ({ page }) => {
  await page.goto('/?seed=1&tab=laws&select=slate');
  await ld(page)(() => {
    (window as unknown as Hook).longDawn.takePower();
    (window as unknown as Hook).longDawn.setInfluence(999);
  });
  await page.getByTestId('tab-laws').click();
  await page.getByTestId('pilot-free_transit').click();
  await expect(page.getByTestId('toast')).toContainText('Piloting Free transit in Slate Hollow');
  await expect(page.getByTestId('law-free_transit')).toContainText('Pilot: Slate Hollow');
});

test('a crisis waits on the cabinet and stops the clock', async ({ page }) => {
  await page.goto('/?seed=1&speed=4');
  await ld(page)(() => (window as unknown as Hook).longDawn.crisis(2));
  await expect(page.getByTestId('event-card')).toContainText('General strike');
  const t = await ld(page)(() => (window as unknown as Hook).longDawn.tick());
  await page.waitForTimeout(1500);
  expect(await ld(page)(() => (window as unknown as Hook).longDawn.tick())).toBe(t);
  await page.getByTestId('respond-0').click();
  await expect(page.getByTestId('event-card')).toHaveCount(0);
  expect(await ld(page)(() => (window as unknown as Hook).longDawn.pending())).toBeNull();
});

test('the autopilot can be switched on', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.getByTestId('autopilot').click();
  await expect(page.getByTestId('autopilot')).toHaveClass(/active/);
});

test('crisis: the general strike', async ({ page }) => {
  await page.goto('/?seed=1&tick=520');
  await ld(page)(() => (window as unknown as Hook).longDawn.crisis(2));
  await expect(page.getByTestId('event-card')).toBeVisible();
  await expect(page).toHaveScreenshot('crisis-strike.png');
});

test('ending: a generation left alone', async ({ page }) => {
  await page.goto('/?seed=1&tick=2080');
  await expect(page.getByTestId('ending-card')).toBeVisible();
  await expect(page.getByTestId('ending-title')).not.toHaveText('');
  await expect(page).toHaveScreenshot('ending-idle.png');
});

test('ending: a new generation starts the next seed', async ({ page }) => {
  await page.goto('/?seed=4&tick=2080');
  await page.getByTestId('new-generation').click();
  await expect(page).toHaveURL(/seed=5/);
  await expect(page.getByTestId('date')).toHaveText('Year 1, Week 1');
});

test('laws: the catalog in government', async ({ page }) => {
  await page.goto('/?seed=1&tab=laws&tick=520');
  await ld(page)(() => (window as unknown as Hook).longDawn.takePower());
  await page.getByTestId('ask-dividend_fund').click();
  await expect(page.getByTestId('forecast-dividend_fund')).toBeVisible();
  await page.getByTestId('laws-panel').evaluate((el) => el.closest('aside')!.scrollTo(0, 0));
  await expect(page).toHaveScreenshot('laws-year11.png');
});
