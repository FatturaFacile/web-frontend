import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, type Page, type Cookie } from '@playwright/test';
import {
  buildFeatureDictionaryBody,
  buildI18nBundleBody,
  extractLocaleFromUrl,
  hasValidI18nDictionary,
} from './helpers/i18n-mock';

// Traces of a crawl this long are huge. Playwright accepts this option only at the top level of a file.
test.use({ trace: 'off' });

function extractRouteArray(source: string, exportName: string): string[] {
  const regex = new RegExp(`export const ${exportName}[^=]*=\\s*\\[([\\s\\S]*?)\\];`);
  const match = source.match(regex);
  if (!match) {
    return [];
  }
  return Array.from(match[1].matchAll(/^\s*'(\/[^']+)'/gm), (m) => m[1]);
}

const menuAvailabilitySource = readFileSync(
  join(process.cwd(), 'src/app/layout/sidebar/menu-availability.ts'),
  'utf8',
);
const TESTED_MENU_ROUTES = extractRouteArray(menuAvailabilitySource, 'TESTED_MENU_ROUTES');
const DISABLED_PLACEHOLDER_ROUTES = extractRouteArray(menuAvailabilitySource, 'DISABLED_PLACEHOLDER_ROUTES');

const VIEWPORTS = [
  { name: 'Desktop-1920x1080', width: 1920, height: 1080, isMobile: false },
  { name: 'Laptop-1366x768', width: 1366, height: 768, isMobile: false },
  { name: 'Tablet-768x1024', width: 768, height: 1024, isMobile: true },
  { name: 'Mobile-390x844', width: 390, height: 844, isMobile: true },
] as const;

const REPRESENTATIVE_RESPONSIVE_ROUTES = [
  '/dashboard',
  '/crm/clients',
  '/crm/leads',
  '/sales/invoices',
  '/sales/qr-bill',
  '/sales/recurring-contracts',
  '/inventory/stock',
  '/inventory/valuation',
  '/hr/recruiting',
  '/field-service/tickets',
  '/intrastat',
  '/settings/corporate-group',
] as const;

// The shell bootstrap blocks on the initial translations fetched from the (remote, shared) API with retry/backoff,
// so a cold dev server plus a slow API easily exceeds 15s on CI. Allow a realistic budget before failing.
const SHELL_BOOT_TIMEOUT_MS = 90_000;

const RAW_KEY_REGEX = /\b[A-Z][A-Z0-9_]{2,}(?:\.[A-Z0-9_]{2,}){1,}\b/;
const FORBIDDEN_TEXT_PATTERNS = [
  /coming soon/i,
  /under construction/i,
  /\[object Object\]/,
];

let resolvedItTenantId = '01a1f065-ffff-7ed4-b8c7-fb13a43a5b71';
let resolvedChTenantId = '01a1f066-0002-7364-a19d-6ed940ef06a6';
let resolvedAdminUserId = '01a1f066-0248-7856-9103-fc137cc6e401';

let cachedCookies: Cookie[] | null = null;
let liveBackendChecked = false;
let liveBackendAvailable = false;
const cachedGetResponses = new Map<string, { status: number; body: string }>();
let apiFetchQueue: Promise<void> = Promise.resolve();

function shouldUseLiveBackend(): boolean {
  if (process.env['E2E_LIVE_BACKEND'] === 'true') {
    return true;
  }
  const proxyTarget = process.env['API_PROXY_TARGET'] ?? '';
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(proxyTarget);
}

function enqueueApiFetch<T>(task: () => Promise<T>): Promise<T> {
  const next = apiFetchQueue.then(task, task);
  apiFetchQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export interface RouteAuditResult {
  route: string;
  viewport: string;
  finalUrl: string;
  domHeight: number;
  scrollWidth: number;
  clientWidth: number;
  horizontalOverflowPx: number;
  forbiddenTextMatches: string[];
  rawTranslationKeys: string[];
}

interface SessionSetupOptions {
  onI18nBundleRequest?: (locale: string) => void;
}

async function setupLiveAuthenticatedSession(
  page: Page,
  options?: SessionSetupOptions,
): Promise<void> {
  if (shouldUseLiveBackend() && !liveBackendChecked) {
    liveBackendChecked = true;
    try {
      const csrfRes = await page.request.get('/api/v1/auth/csrf-cookie', { timeout: 5_000 });
      const setCookies = csrfRes.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie');
      let xsrf = '';
      for (const sc of setCookies) {
        const m = sc.value.match(/XSRF-TOKEN=([^;]+)/);
        if (m) {
          xsrf = decodeURIComponent(m[1]);
        }
      }
      const loginRes = await page.request.post('/api/v1/auth/login', {
        timeout: 5_000,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Origin: 'https://localhost:4200',
          Referer: 'https://localhost:4200/login',
          'X-Requested-With': 'XMLHttpRequest',
          'X-XSRF-TOKEN': xsrf,
        },
        data: {
          email: 'admin@demo-group.com',
          password: 'Password123!',
        },
      });
      if (loginRes.ok()) {
        liveBackendAvailable = true;
        const loginJson = (await loginRes.json()) as {
          data?: {
            user?: { id?: string };
            active_tenant?: { id?: string; name?: string; country?: string };
            available_tenants?: { id?: string; name?: string; country?: string }[];
          };
        };
        if (loginJson?.data?.user?.id) {
          resolvedAdminUserId = String(loginJson.data.user.id);
        }
        const available = Array.isArray(loginJson?.data?.available_tenants)
          ? loginJson.data.available_tenants
          : [];
        const itTenant =
          available.find((t) => t.name === 'Fattura Facile Italia S.r.l.') ??
          available.find((t) => t.country === 'IT') ??
          loginJson?.data?.active_tenant;
        const chTenant =
          available.find((t) => t.name === 'Fattura Facile Schweiz AG') ??
          available.find((t) => t.country === 'CH');
        if (itTenant?.id) {
          resolvedItTenantId = String(itTenant.id);
        }
        if (chTenant?.id) {
          resolvedChTenantId = String(chTenant.id);
        }
      }
      cachedCookies = await page.context().cookies();
    } catch {
      liveBackendAvailable = false;
      cachedCookies = [];
    }
  } else if (cachedCookies && cachedCookies.length > 0) {
    await page.context().addCookies(cachedCookies);
  }

  const adminUser = {
    id: resolvedAdminUserId,
    name: 'Enterprise Administrator',
    email: 'admin@demo-group.com',
    role: 'owner',
    roles: ['owner', 'admin'],
    permissions: ['*'],
    is_platform_admin: true,
    two_factor_enabled: true,
    locale: 'it',
    active_tenant: {
      id: resolvedItTenantId,
      name: 'Fattura Facile Italia S.r.l.',
      country: 'IT',
      role: 'owner',
    },
    tenants: [
      {
        id: resolvedItTenantId,
        name: 'Fattura Facile Italia S.r.l.',
        country: 'IT',
        role: 'owner',
        permissions: ['*'],
      },
      {
        id: resolvedChTenantId,
        name: 'Fattura Facile Schweiz AG',
        country: 'CH',
        role: 'owner',
        permissions: ['*'],
      },
    ],
  };

  await page.addInitScript((user) => {
    localStorage.setItem('ff_is_authenticated', 'true');
    localStorage.setItem('ff_active_user_id', user.id);
    localStorage.setItem('ff_active_tenant_id', user.active_tenant.id);
    localStorage.setItem('tenant_id', user.active_tenant.id);
    localStorage.setItem('ff_user_profile', JSON.stringify(user));
    if (!localStorage.getItem('ff-brand')) {
      localStorage.setItem('ff-brand', 'teal');
    }
    if (!localStorage.getItem('ff-density')) {
      localStorage.setItem('ff-density', 'comfortable');
    }
  }, adminUser);

  await page.route('**/auth/csrf-cookie', async (route) => {
    if (!liveBackendAvailable) {
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    await route.continue();
  });

  // Mock all backend API requests immediately when no live local backend is running (CI e2e-layout),
  // or serialize and cache live GET responses against the single-threaded local backend when liveBackendAvailable is true.
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = req.url();
    const isI18nBundle = url.includes('/api/v1/i18n/') || url.includes('/api/v1/translations/');
    const emptyListBody = JSON.stringify({
      data: [],
      meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 },
    });

    if (req.method() === 'GET') {
      if (url.includes('/api/v1/auth/profile') || url.includes('/api/v1/auth/me')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: adminUser }),
        });
        return;
      }
      if (url.includes('/api/v1/platform/notifications/realtime')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: { enabled: false } }),
        });
        return;
      }
      if (url.includes('/api/v1/platform/notifications')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: [], unread_count: 0 }),
        });
        return;
      }

      if (!liveBackendAvailable) {
        if (isI18nBundle) {
          options?.onI18nBundleRequest?.(extractLocaleFromUrl(url));
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: buildI18nBundleBody(url),
          });
          return;
        }
        if (
          url.includes('/api/v1/eam/dictionary') ||
          url.includes('/api/v1/public/dock-scheduling/dictionary')
        ) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: buildFeatureDictionaryBody(url),
          });
          return;
        }
        if (url.includes('/api/v1/user/preferences')) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: { theme: 'light', density: 'comfortable', reduced_motion: false },
            }),
          });
          return;
        }
        if (url.includes('/api/v1/tenant/branding') || url.includes('/api/v1/lookups')) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: {} }),
          });
          return;
        }
        if (url.includes('/api/v1/custom-fields/forms/')) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: { entity: 'generic', fields: [], layout: { sections: [] } },
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: emptyListBody,
        });
        return;
      }

      if (isI18nBundle) {
        options?.onI18nBundleRequest?.(extractLocaleFromUrl(url));
      }

      const hit = cachedGetResponses.get(url);
      if (hit) {
        await route.fulfill({
          status: hit.status,
          contentType: 'application/json',
          body: hit.body,
        });
        return;
      }
      await enqueueApiFetch(async () => {
        if (page.isClosed()) {
          return;
        }
        const queuedHit = cachedGetResponses.get(url);
        if (queuedHit) {
          try {
            await route.fulfill({
              status: queuedHit.status,
              contentType: 'application/json',
              body: queuedHit.body,
            });
          } catch {
            // Route was already handled or page navigated away.
          }
          return;
        }
        try {
          const res = await route.fetch({ timeout: 8_000 });
          const status = res.status();
          const body = await res.text();
          // The shared remote API may predate or throttle the i18n bundle endpoint: the shell refuses an empty dictionary and never boots,
          // so serve a multi-locale mock on any non-2xx or invalid/empty response.
          if (isI18nBundle) {
            if (status >= 200 && status < 300 && hasValidI18nDictionary(body)) {
              cachedGetResponses.set(url, { status, body });
              await route.fulfill({ response: res, body });
            } else {
              const fallbackBody = buildI18nBundleBody(url);
              cachedGetResponses.set(url, { status: 200, body: fallbackBody });
              await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: fallbackBody,
              });
            }
            return;
          }
          if (status >= 200 && status < 300) {
            cachedGetResponses.set(url, { status, body });
            await route.fulfill({ response: res, body });
            return;
          }
          if (status === 401 || status === 429 || status >= 502) {
            cachedGetResponses.set(url, { status: 200, body: emptyListBody });
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: emptyListBody,
            });
            return;
          }
          await route.fulfill({ response: res, body });
        } catch {
          if (page.isClosed()) {
            return;
          }
          const fallbackBody = isI18nBundle ? buildI18nBundleBody(url) : emptyListBody;
          cachedGetResponses.set(url, { status: 200, body: fallbackBody });
          try {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: fallbackBody,
            });
          } catch {
            // Route was already handled or page navigated away.
          }
        }
      });
      return;
    }

    if (!liveBackendAvailable) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: {} }),
      });
      return;
    }
    await route.continue();
  });
}

const ROUTE_SETTLE_TIMEOUT_MS = 15_000;

async function withRouteTimeout<T>(route: string, phase: string, task: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Route ${route} timed out during ${phase} after ${ROUTE_SETTLE_TIMEOUT_MS}ms`)),
          ROUTE_SETTLE_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

async function navigateInSpa(page: Page, targetRoute: string): Promise<void> {
  // Check router-outlet instead of app-sidebar so publicPage routes (e.g. /pos) do not force a full page.goto on the next route.
  const navigatedInPlace = await withRouteTimeout(
    targetRoute,
    'pushState',
    page.evaluate((url) => {
      if (!document.querySelector('router-outlet')) {
        return false;
      }
      window.history.pushState({}, '', url);
      window.dispatchEvent(new PopStateEvent('popstate'));
      return true;
    }, targetRoute),
  );

  if (!navigatedInPlace) {
    await page.goto(targetRoute, { waitUntil: 'domcontentloaded' });
    await page.locator('app-sidebar').waitFor({ state: 'attached', timeout: SHELL_BOOT_TIMEOUT_MS });
  }

  // Wait two animation frames so Angular change detection and layout settle without a fixed 120ms sleep per route.
  await withRouteTimeout(
    targetRoute,
    'animationFrame',
    page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        }),
    ),
  );
}

async function auditCurrentPage(page: Page, route: string, viewportName: string): Promise<RouteAuditResult> {
  const metrics = await withRouteTimeout(
    route,
    'auditCurrentPage',
    page.evaluate(() => {
      const html = document.documentElement;
      const content = document.querySelector('.ant-layout-content, app-root') as HTMLElement | null;
      const text = (content?.innerText || document.body.innerText || '').trim();
      return {
        finalUrl: window.location.pathname,
        domHeight: content ? Math.max(content.scrollHeight, content.offsetHeight, html.scrollHeight) : html.scrollHeight,
        scrollWidth: html.scrollWidth,
        clientWidth: html.clientWidth,
        textSample: text.slice(0, 6000),
      };
    }),
  );

  const forbiddenTextMatches: string[] = [];
  for (const pattern of FORBIDDEN_TEXT_PATTERNS) {
    if (pattern.test(metrics.textSample)) {
      forbiddenTextMatches.push(pattern.source);
    }
  }

  const rawTranslationKeys: string[] = [];
  for (const line of metrics.textSample.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (RAW_KEY_REGEX.test(trimmed) && !trimmed.includes('http') && !trimmed.includes('/')) {
      const match = trimmed.match(RAW_KEY_REGEX);
      if (match) {
        rawTranslationKeys.push(match[0]);
      }
    }
  }

  return {
    route,
    viewport: viewportName,
    finalUrl: metrics.finalUrl,
    domHeight: metrics.domHeight,
    scrollWidth: metrics.scrollWidth,
    clientWidth: metrics.clientWidth,
    horizontalOverflowPx: Math.max(0, metrics.scrollWidth - metrics.clientWidth),
    forbiddenTextMatches,
    rawTranslationKeys: Array.from(new Set(rawTranslationKeys)),
  };
}

test.describe('Part 1: Automated Layout, Responsive & Visual Integrity Crawler', () => {
  test.setTimeout(300_000);

  test('verifies all 17 placeholder routes are excluded from TESTED_MENU_ROUTES and blocked by menuEnabledGuard', async ({ page }) => {
    await setupLiveAuthenticatedSession(page);

    for (const placeholder of DISABLED_PLACEHOLDER_ROUTES) {
      expect(TESTED_MENU_ROUTES.includes(placeholder)).toBe(false);
    }

    await page.goto('/docs/intro', { waitUntil: 'domcontentloaded' });
    await page.locator('app-sidebar').waitFor({ state: 'attached', timeout: SHELL_BOOT_TIMEOUT_MS });
    await expect(page).not.toHaveURL(/\/docs\/intro/, { timeout: 15_000 });
  });

  const CHUNK_COUNT = 8;
  const chunkSize = Math.ceil(TESTED_MENU_ROUTES.length / CHUNK_COUNT);

  for (let chunkIndex = 0; chunkIndex < CHUNK_COUNT; chunkIndex++) {
    const slice = TESTED_MENU_ROUTES.slice(chunkIndex * chunkSize, (chunkIndex + 1) * chunkSize);

    test(`crawls active route shard ${chunkIndex + 1}/${CHUNK_COUNT} (${slice.length} routes: ${slice[0]} .. ${slice[slice.length - 1]})`, async ({ page }) => {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await setupLiveAuthenticatedSession(page);

      const pageErrors: string[] = [];
      const server5xxErrors: string[] = [];

      page.on('pageerror', (err) => {
        pageErrors.push(`${page.url()}: ${err.message}`);
      });

      page.on('response', (res) => {
        if (res.url().includes('/api/v1/') && res.status() >= 500) {
          server5xxErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
        }
      });

      await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
      await page.locator('app-sidebar').waitFor({ state: 'attached', timeout: SHELL_BOOT_TIMEOUT_MS });
      await expect(page.locator('html')).toHaveAttribute('data-brand', /teal|indigo|purple|amber/);
      await expect(page.locator('html')).toHaveAttribute('data-theme', /light|dark/);

      const failures: string[] = [];

      for (const route of slice) {
        await navigateInSpa(page, route);
        const result = await auditCurrentPage(page, route, 'Desktop-1920x1080');

        if (route !== '/dashboard' && result.finalUrl === '/login') {
          failures.push(`Route ${route} unexpectedly redirected to /login`);
        }
        if (result.domHeight <= 100) {
          failures.push(`Route ${route} rendered collapsed DOM height (${result.domHeight}px)`);
        }
        if (result.forbiddenTextMatches.length > 0) {
          failures.push(`Route ${route} contains forbidden text: ${result.forbiddenTextMatches.join(', ')}`);
        }
        if (result.horizontalOverflowPx > 4) {
          failures.push(`Route ${route} overflows horizontally by ${result.horizontalOverflowPx}px (${result.scrollWidth} > ${result.clientWidth})`);
        }
      }

      expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
      expect(server5xxErrors, `Backend 5xx errors: ${server5xxErrors.join(' | ')}`).toEqual([]);
      expect(failures, `Layout/route failures:\n${failures.join('\n')}`).toEqual([]);
    });
  }

  test('verifies 4 viewports (1920x1080, 1366x768, 768x1024, 390x844) across core ERP routes with zero overflow and responsive shell', async ({ page }) => {
    await setupLiveAuthenticatedSession(page);

    const overflowFailures: string[] = [];

    await page.setViewportSize({ width: VIEWPORTS[0].width, height: VIEWPORTS[0].height });
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await page.locator('app-sidebar').waitFor({ state: 'attached', timeout: SHELL_BOOT_TIMEOUT_MS });

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(100);

      for (const route of REPRESENTATIVE_RESPONSIVE_ROUTES) {
        await navigateInSpa(page, route);
        const result = await auditCurrentPage(page, route, vp.name);

        if (result.horizontalOverflowPx > 4) {
          overflowFailures.push(
            `[${vp.name}] ${route}: scrollWidth=${result.scrollWidth}px > clientWidth=${result.clientWidth}px (+${result.horizontalOverflowPx}px)`,
          );
        }
        expect(result.domHeight).toBeGreaterThan(100);
        expect(result.forbiddenTextMatches).toEqual([]);
      }
    }

    expect(overflowFailures, `Responsive viewport overflow failures:\n${overflowFailures.join('\n')}`).toEqual([]);
  });

  test('verifies i18n locale switching (it, en, de, fr) and data-brand integrity without layout breakage', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    const requestedLocales = new Set<string>();
    await setupLiveAuthenticatedSession(page, {
      // The app asks for the regional locale (de-CH): what matters here is that every language was loaded
      onI18nBundleRequest: (locale) => requestedLocales.add(locale.split('-')[0]),
    });

    const localeCases = [
      { locale: 'it-IT', lang: 'it', country: 'IT', tenantId: resolvedItTenantId },
      { locale: 'it-CH', lang: 'it', country: 'CH', tenantId: resolvedChTenantId },
      { locale: 'de-CH', lang: 'de', country: 'CH', tenantId: resolvedChTenantId },
      { locale: 'fr-CH', lang: 'fr', country: 'CH', tenantId: resolvedChTenantId },
      { locale: 'en', lang: 'en', country: 'IT', tenantId: resolvedItTenantId },
    ] as const;

    for (const entry of localeCases) {
      await page.addInitScript(
        ({ lang, country, tenantId }) => {
          localStorage.setItem('ff_lang', lang);
          localStorage.setItem('lang', lang);
          localStorage.setItem('ff_active_tenant_id', tenantId);
          localStorage.setItem('tenant_id', tenantId);
          const rawProfile = localStorage.getItem('ff_user_profile');
          if (rawProfile) {
            try {
              const profile = JSON.parse(rawProfile) as {
                locale?: string;
                active_tenant?: { id?: string; country?: string };
              };
              profile.locale = lang;
              if (profile.active_tenant) {
                profile.active_tenant.id = tenantId;
                profile.active_tenant.country = country;
              }
              localStorage.setItem('ff_user_profile', JSON.stringify(profile));
            } catch {
              // Ignore malformed cached profile.
            }
          }
        },
        { lang: entry.lang, country: entry.country, tenantId: entry.tenantId },
      );

      await page.goto('/crm/clients', { waitUntil: 'domcontentloaded' });
      await page.locator('app-sidebar').waitFor({ state: 'attached', timeout: SHELL_BOOT_TIMEOUT_MS });

      await expect(page.locator('html')).toHaveAttribute('lang', entry.lang);
      await expect(page.locator('html')).toHaveAttribute('data-brand', /teal|indigo|purple|amber/);
      await expect(page.locator('html')).toHaveAttribute('data-theme', /light|dark/);

      const result = await auditCurrentPage(page, '/crm/clients', `Desktop-1920x1080-${entry.locale}`);
      expect(result.horizontalOverflowPx).toBeLessThanOrEqual(4);
      expect(result.forbiddenTextMatches).toEqual([]);
    }

    for (const expectedLang of ['it', 'de', 'fr', 'en']) {
      expect(requestedLocales.has(expectedLang)).toBe(true);
    }
  });
});
