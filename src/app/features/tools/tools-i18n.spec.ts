import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEEDED_LANGUAGES, seededTuple } from '../../../testing/seeded-dictionaries';

/** The files of the shared foundation of the tools: every key they spell out must be seeded by the API. */
const SOURCES = [
  '../../shared/components/export-buttons/export-buttons.component.ts',
  '../../shared/components/file-dropzone/file-dropzone.component.ts',
  '../../shared/components/pdf-preview/pdf-preview.component.ts',
  '../../shared/components/qr-code/qr-code.component.ts',
  './drafts/tool-drafts.store.ts',
  './drafts/tool-drafts-panel.component.html',
  './tool-calculation.ts',
  './vat-calculator/vat-calculator.component.ts',
  './vat-calculator/vat-calculator.component.html',
  './margin-calculator/margin-calculator.component.ts',
  './margin-calculator/margin-calculator.component.html',
  './working-hours/working-hours.component.html',
  './telework/telework.component.html',
  './qr-generator/qr-generator.component.ts',
  './qr-generator/qr-generator.component.html',
  './vcard-qr/vcard-qr.component.ts',
  './vcard-qr/vcard-qr.component.html',
  './qr-payment-slip/qr-payment-slip.component.ts',
  './qr-payment-slip/qr-payment-slip.component.html',
  './billing/billing.component.ts',
  './billing/billing.component.html',
  './commercial-letter/commercial-letter.component.ts',
  './commercial-letter/commercial-letter.component.html',
  './documents/document-fields.ts',
  './documents/party-fields.component.ts',
  './documents/contact-picker.component.ts',
  './documents/logo-field.component.ts',
  './camt-statement/camt-statement.component.ts',
  './camt-statement/camt-statement.component.html',
  './mail-merge/mail-merge.component.ts',
  './mail-merge/mail-merge.component.html',
  './payroll/salary-fields.component.html',
  './payroll/payroll-table.component.ts',
  './net-salary/net-salary.component.ts',
  './net-salary/net-salary.component.html',
  './employer-cost/employer-cost.component.ts',
  './employer-cost/employer-cost.component.html',
  './pdf-editor/pdf-editor.component.ts',
  './pdf-editor/pdf-editor.component.html',
  './pdf-editor/pdf-editor-page.component.ts',
  './pdf-editor/pdf-editor-page.component.html',
  './tools.routes.ts',
];

const keys = [
  ...new Set(
    SOURCES.flatMap((source) =>
      // A key that ends in "_" is completed at run time and cannot be checked from the text.
      [
        ...readFileSync(resolve(__dirname, source), 'utf8').matchAll(
          /['"]((?:TOOLS\.(?:COMMON|DRAFTS|CALCULATION|VAT_CALCULATOR|MARGIN_CALCULATOR|WORKING_HOURS|TELEWORK|QR_GENERATOR|VCARD|PAYMENT_SLIP|DOCUMENT|LETTER|CAMT|MAIL_MERGE|PAYROLL|NET_SALARY|EMPLOYER_COST|PDF_EDITOR)|NAV\.TOOL)[A-Z_.]*)['"]/g,
        ),
      ]
        .map((match) => match[1])
        .filter((key) => !key.endsWith('_')),
    ),
  ),
];

describe('tools translations', () => {
  it('finds the keys of the foundation', () => {
    expect(keys).toContain('TOOLS.COMMON.DRAFT_CONFLICT');
    expect(keys).toContain('NAV.TOOL_TELEWORK');
    expect(keys.length).toBeGreaterThan(40);
  });

  it.each(keys)('%s is seeded in every language', (key) => {
    const texts = seededTuple(key);

    expect(texts).toHaveLength(SEEDED_LANGUAGES.length);
    expect(texts.filter((text) => text.trim() === '')).toEqual([]);
  });
});
