import { act, col, ResourceColumn, ResourceField, ResourcePageConfig, rf, req, whenIn } from '@shared';

/** Preferential origin certificates (`Modules\Customs\Enums\OriginCertificateType`, `OriginCertificateStatus`, `OriginCriterion`). */
export const CUSTOMS_CERTIFICATE_TYPES = ['eur1', 'eur_med', 'atr'] as const;
export const CUSTOMS_CERTIFICATE_STATUSES = ['issued', 'cancelled', 'replaced'] as const;
export const CUSTOMS_ORIGIN_CRITERIA = ['P', 'W', 'Q', 'Y', 'X'] as const;
export const CUSTOMS_CERTIFICATE_LANGUAGES = ['it_en', 'it_de', 'it_fr'] as const;

const label = (key: string): string => `CUSTOMS_CERT.F.${key}`;
const field = (f: ResourceField, key: string): ResourceField => ({ ...f, labelKey: label(key) });
const column = (key: string, labelName: string, type?: ResourceColumn['type']): ResourceColumn => col(key, type, label(labelName));

const LINE_FIELDS: ResourceField[] = [
  field(req(rf.uuid('invoice_item_id')), 'LINE_ITEM'),
  field(rf.text('hs_code', { maxLength: 12 }), 'HS_CODE'),
  field(rf.select('origin_criterion', CUSTOMS_ORIGIN_CRITERIA), 'CRITERION'),
  field(rf.text('origin_criterion_detail', { maxLength: 120 }), 'CRITERION_DETAIL'),
  field(rf.decimal('gross_weight_kg', { min: 0 }), 'GROSS_WEIGHT'),
];

const ISSUE_FIELDS: ResourceField[] = [
  field(req(rf.uuid('invoice_id')), 'INVOICE'),
  field(req(rf.select('certificate_type', CUSTOMS_CERTIFICATE_TYPES)), 'TYPE'),
  field(req(rf.text('issuing_authority', { maxLength: 160 })), 'AUTHORITY'),
  field(rf.text('issuing_place', { maxLength: 120 }), 'PLACE'),
  field(rf.date('issued_on'), 'ISSUED_ON'),
  field(rf.text('certificate_number', { maxLength: 40 }), 'NUMBER'),
  field(rf.uuid('declaration_id'), 'DECLARATION'),
  field(rf.textarea('transport_details', { maxLength: 2000 }), 'TRANSPORT'),
  field(rf.textarea('remarks', { maxLength: 2000 }), 'REMARKS'),
  field(rf.lines('lines', LINE_FIELDS), 'LINES'),
];

const REPLACE_FIELDS: ResourceField[] = [
  field(req(rf.textarea('reason', { maxLength: 2000 })), 'REASON'),
  field(rf.text('issuing_authority', { maxLength: 160 }), 'AUTHORITY'),
  field(rf.text('issuing_place', { maxLength: 120 }), 'PLACE'),
  field(rf.date('issued_on'), 'ISSUED_ON'),
  field(rf.textarea('transport_details', { maxLength: 2000 }), 'TRANSPORT'),
  field(rf.textarea('remarks', { maxLength: 2000 }), 'REMARKS'),
];

/** EUR.1, EUR-MED and A.TR certificates generated from invoices, with their print, replacement and cancellation. */
export const CUSTOMS_ORIGIN_CERTIFICATES_PAGE: ResourcePageConfig = {
  titleKey: 'CUSTOMS_CERT.PAGE',
  tabs: [
    {
      id: 'origin-certificates',
      titleKey: 'CUSTOMS_CERT.TAB',
      module: 'customs',
      list: {
        path: '/customs/origin-certificates',
        columns: [
          column('certificate_number', 'NUMBER'),
          column('certificate_type', 'TYPE', 'tag'),
          column('status', 'STATUS', 'tag'),
          column('consignee_name', 'CONSIGNEE'),
          column('destination_country', 'DESTINATION'),
          column('invoice_number', 'INVOICE_NUMBER'),
          column('agreement_code', 'AGREEMENT'),
          column('issued_on', 'ISSUED_ON', 'date'),
          column('valid_until', 'VALID_UNTIL', 'date'),
          column('is_expired', 'EXPIRED', 'bool'),
          column('lines_count', 'LINES'),
        ],
        filters: [
          field(rf.text('search', { maxLength: 100 }), 'SEARCH'),
          field(rf.select('status', CUSTOMS_CERTIFICATE_STATUSES), 'STATUS'),
          field(rf.select('certificate_type', CUSTOMS_CERTIFICATE_TYPES), 'TYPE'),
        ],
      },
      create: act('POST', 'CUSTOMS_CERT.ACTION_NEW', '/customs/origin-certificates', { fields: ISSUE_FIELDS }),
      detailPath: '/customs/origin-certificates/{id}',
      toolbar: [
        act('GET', 'CUSTOMS_CERT.ACTION_ELIGIBILITY', '/customs/origin-certificates/eligibility', {
          fields: [field(req(rf.uuid('invoice_id')), 'INVOICE')],
          showResult: true,
        }),
      ],
      rowActions: [
        act('GET', 'CUSTOMS_CERT.ACTION_PDF', '/customs/origin-certificates/{id}/pdf', {
          fields: [field(rf.select('language', CUSTOMS_CERTIFICATE_LANGUAGES, { defaultValue: 'it_en' }), 'LANGUAGE')],
          download: true,
        }),
        act('POST', 'CUSTOMS_CERT.ACTION_REPLACE', '/customs/origin-certificates/{id}/replace', { fields: REPLACE_FIELDS, visible: whenIn('status', 'issued') }),
        act('POST', 'CUSTOMS_CERT.ACTION_CANCEL', '/customs/origin-certificates/{id}/cancel', {
          fields: [field(req(rf.textarea('reason', { maxLength: 2000 })), 'REASON')],
          danger: true,
          visible: whenIn('status', 'issued'),
        }),
      ],
    },
  ],
};
