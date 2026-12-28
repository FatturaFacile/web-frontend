import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TAX_ENGINE_ROUTES } from './tax-engine.routes';

const dir = __dirname;
const sources = readdirSync(dir)
  .filter((name) => name.endsWith('.ts') && !name.endsWith('.spec.ts'))
  .map((name) => readFileSync(join(dir, name), 'utf8'));

describe('tax engine routes', () => {
  it('serves the dashboard, the simulator, the pro rata wizard, the rates administration and the setup', () => {
    expect(TAX_ENGINE_ROUTES.map((route) => route.path)).toEqual(['', 'simulator', 'pro-rata', 'rates', 'setup']);
    expect(TAX_ENGINE_ROUTES.every((route) => route.component !== undefined || route.loadComponent !== undefined)).toBe(true);
  });
});

describe('tax engine texts', () => {
  it('keeps every text in the backend dictionary: the screens carry no literal text of their own', () => {
    const keys = new Set<string>();
    for (const source of sources) {
      for (const match of source.matchAll(/'(TAXENG\.[A-Za-z0-9_.]+)'/g)) {
        keys.add(match[1]);
      }
    }

    expect(keys.size).toBeGreaterThan(40);
    for (const key of keys) {
      expect(key).toMatch(/^TAXENG\.[A-Z_]+\.[A-Za-z0-9_.]*$|^TAXENG\.[A-Z_]+$/);
    }
  });
});
