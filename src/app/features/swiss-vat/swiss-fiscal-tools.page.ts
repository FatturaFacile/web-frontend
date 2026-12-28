import { SwissFiscalToolsResourceService } from '@core/api/swiss-fiscal-tools-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req } from '@shared';

/** Address of the creditor and of the debtor of a QR-bill: name, postal code, town and country are mandatory. */
const isQrParty = (parsed: unknown): boolean =>
  typeof parsed === 'object' &&
  parsed !== null &&
  ['name', 'postal_code', 'town', 'country'].every((key) => {
    const value = (parsed as Record<string, unknown>)[key];
    return typeof value === 'string' && value.trim() !== '';
  });

const QR_BILL_FIELDS = [
  req(rf.text('iban', { maxLength: 34 })),
  req(rf.select('currency', ['CHF', 'EUR'], { defaultValue: 'CHF' })),
  rf.decimal('amount', { positive: true }),
  req(rf.select('reference_type', ['QRR', 'SCOR', 'NON'], { defaultValue: 'NON' })),
  rf.text('reference', { maxLength: 40 }),
  rf.text('message', { maxLength: 140 }),
  rf.text('bill_information', { maxLength: 140 }),
  rf.select('language', ['it', 'de', 'fr', 'en']),
  req(rf.json('creditor', { jsonCheck: isQrParty })),
  rf.json('debtor', { jsonCheck: isQrParty }),
];

/** Swiss fiscal tools: official VAT rates, QR-bill payment slips, camt.054 reading and fiscal documents of the invoices. */
export const SWISS_FISCAL_TOOLS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.SWISS_FISCAL_TOOLS',
  api: SwissFiscalToolsResourceService,
  tabs: [
    {
      id: 'vat-rates',
      titleKey: 'RES.P.swiss_vat_rates',
      module: 'swiss_fiscal',
      list: {
        path: '/swiss-fiscal/vat-rates',
        columns: [...cols('code'), col('percent', 'decimal')],
      },
      toolbar: [
        act('POST', 'RES.A.generate_qr_bill', '/swiss-fiscal/qr-bills', {
          fields: QR_BILL_FIELDS,
          download: true,
        }),
        act('POST', 'RES.A.read_camt054', '/swiss-fiscal/camt054', {
          fields: [req(rf.textarea('xml', { maxLength: 5_000_000 }))],
          showResult: true,
        }),
        act('POST', 'RES.A.generate_fiscal_document', '/swiss-fiscal/fiscal-documents', {
          fields: [
            req(rf.select('country', ['IT'], { defaultValue: 'IT' })),
            req(rf.uuid('invoice_id')),
          ],
          download: true,
        }),
      ],
    },
  ],
};
