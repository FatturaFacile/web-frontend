import { expect, test } from '@playwright/test';

test.describe('Fiscal Engine module', () => {
  test('renders overview page, loads countries and VAT rates', async ({ page }) => {
    await page.route('**/api/v1/fiscal-engine/countries', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, message: 'ok', data: ['CH', 'IT'] }),
      });
    });

    await page.route('**/api/v1/fiscal-engine/CH/vat-rates*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'ok',
          data: { country: 'CH', on: '2026-01-01', rates: { standard: '8.1', reduced: '2.6' } },
        }),
      });
    });

    await page.goto('/fiscal-engine');
    await expect(page.getByText('8.1%')).toBeVisible();
  });

  test('navigates to rules page and displays fiscal rules table', async ({ page }) => {
    await page.route('**/api/v1/fiscal-engine/rules*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'ok',
          data: [
            {
              id: 'rule-1',
              scope: 'global',
              country: 'CH',
              rule_type: 'vat',
              code: 'STD',
              value_decimal: '8.100000',
              value: null,
              valid_from: '2026-01-01',
              valid_to: null,
              is_active: true,
              legal_reference: 'MWSTG Art. 25',
              notes: null,
            },
          ],
          meta: { current_page: 1, from: 1, last_page: 1, per_page: 50, to: 1, total: 1 },
        }),
      });
    });

    await page.goto('/fiscal-engine/rules');
    await expect(page.getByText('STD')).toBeVisible();
    await expect(page.getByText('8.100000')).toBeVisible();
  });

  test('validates XML document on xml-check page', async ({ page }) => {
    await page.route('**/api/v1/fiscal-engine/xml-schemas', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'ok',
          data: [{ schema: 'fatturapa', version: '1.2' }],
        }),
      });
    });

    await page.route('**/api/v1/fiscal-engine/xml-preflight', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'ok',
          data: { schema: 'fatturapa', version: '1.2', checked: true, valid: true, errors: [] },
        }),
      });
    });

    await page.goto('/fiscal-engine/xml-check');
    await page.locator('#xml-payload').fill('<FatturaElettronica/>');
    await page.getByRole('button').first().click();
    await expect(page.getByText('fatturapa')).toBeVisible();
  });
});
