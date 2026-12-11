import { defineConfig, devices } from '@playwright/test';

// Fixed viewport and scale so screenshot baselines compare run to run.
// Baselines are per platform: each OS keeps its own set.
export default defineConfig({
  testDir: 'tests/e2e',
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{arg}{ext}',
  fullyParallel: true,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'test-results/report' }]],
  outputDir: 'test-results/artifacts',
  expect: {
    toHaveScreenshot: { threshold: 0.02, maxDiffPixels: 60, animations: 'disabled' },
  },
  use: {
    baseURL: 'http://localhost:5167',
    // Intro cards off unless a test turns them on (intro.spec.ts), so screenshots and timing stay clean.
    storageState: 'tests/e2e/tips-off.json',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } }],
  webServer: {
    // Its own port, never reused, so a dev server left open cannot be tested by mistake.
    command: 'npx vite --port 5167 --strictPort',
    url: 'http://localhost:5167',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
