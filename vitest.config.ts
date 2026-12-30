import { configDefaults, defineConfig } from 'vitest/config';
import { resolve } from 'node:path';
import angular from '@analogjs/vite-plugin-angular';

// The CI runner narrows the Angular compilation to the specs of one batch: compiling the whole application, which the
// plugin does before the first test, no longer fits in the memory of the runner
const tsconfig = process.env['VITEST_TSCONFIG'];

export default defineConfig({
  plugins: [angular(tsconfig ? { tsconfig } : undefined)],
  test: {
    globals: true,
    pool: process.platform === 'linux' ? 'forks' : 'threads',
    // Playwright E2E specs live in tests/ and e2e/ and must not be run by Vitest
    // Agent worktrees under .claude/ hold full repo copies and must not be collected either
    exclude: [...configDefaults.exclude, 'tests/**', 'e2e/**', '.claude/**'],
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    testTimeout: 20000,
    hookTimeout: 30000,
    reporters: ['default'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 90,
        statements: 90,
      },
      exclude: [
        'coverage/**',
        'dist/**',
        '**/[.]**',
        '**/*.d.ts',
        'src/environments/**',
        'src/main.ts',
      ],
    },
  },
  resolve: {
    alias: {
      '@core': resolve(import.meta.dirname, './src/app/core'),
      '@domain': resolve(import.meta.dirname, './src/app/domain'),
      '@data-access': resolve(import.meta.dirname, './src/app/data-access'),
      '@shared': resolve(import.meta.dirname, './src/app/shared'),
      '@features': resolve(import.meta.dirname, './src/app/features'),
      '@env': resolve(import.meta.dirname, './src/environments/environment.ts'),
    },
  },
});
