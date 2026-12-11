import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths, so the desktop build can load dist/index.html from disk.
  base: './',
  server: { port: 5169, strictPort: true },
  preview: { port: 5168, strictPort: true },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
