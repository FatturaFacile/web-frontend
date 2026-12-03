import {
  act,
  col,
  cols,
  ResourcePageConfig,
  ResourcePanelConfig,
  rf,
  req,
  tagCol,
  whenIn,
} from '@shared';
import { yearScope } from '../governance/scopes';

const MODULE = 'associations';

const MEMBER_STATUSES = ['candidate', 'active', 'inactive', 'ceased'] as const;
const DUES_STANDINGS = ['settled', 'attention', 'overdue'] as const;
const FUND_TYPES = ['unrestricted', 'temporarily_restricted', 'board_designated'] as const;
const FUND_DIRECTIONS = ['inflow', 'outflow'] as const;
const FILING_FORMS = ['ordinary', 'cash'] as const;

const FUND_FIELDS = [
  req(rf.text('code', { maxLength: 50 })),
  req(rf.text('name', { maxLength: 255 })),
  req(rf.select('fund_type', FUND_TYPES)),
  rf.textarea('description', { maxLength: 5000 }),
  rf.decimal('target_amount', { positive: true }),
  rf.date('starts_on'),
  rf.date('ends_on', { notBefore: 'starts_on' }),
  rf.bool('is_active', { defaultValue: true }),
];

/** Member register with category, household, voting right and state of the dues; the Libro Soci / Mitgliederverzeichnis export. */
const DIRECTORY_PANEL: ResourcePanelConfig = {
  id: 'nonprofit-directory',
  titleKey: 'RES.P.nonprofit_directory',
  module: MODULE,
  list: {
    path: '/associations/nonprofit/member-directory',
    filters: [
      rf.text('search', { maxLength: 100 }),
      rf.select('status', MEMBER_STATUSES),
      rf.select('dues', DUES_STANDINGS),
      rf.bool('voting_rights'),
    ],
    columns: [
      ...cols('member_number', 'name', 'category'),
      col('household.name', undefined, 'RES.F.household'),
      col('voting_rights', 'bool'),
      tagCol('status'),
      tagCol('dues'),
      col('joined_on', 'date'),
    ],
  },
  rowLink: { labelKey: 'RES.A.nonprofit_open_member', route: '/associations/members/{id}' },
  rowActions: [
    act('PUT', 'RES.A.nonprofit_household', '/associations/nonprofit/members/{id}/household', {
      fields: [rf.uuid('family_id'), rf.bool('is_household_head'), rf.bool('voting_rights')],
    }),
  ],
  toolbar: [
    act('GET', 'RES.A.nonprofit_export_register', '/associations/members/export', {
      download: true,
    }),
    act('GET', 'RES.A.nonprofit_register_pdf', '/associations/books/members/pdf', {
      download: true,
    }),
  ],
};

/** Default categories (active, youth, honorary, family, corporate sponsor), their annual fee plans, the household discount and the fund templates. */
const DEFAULTS_PANEL: ResourcePanelConfig = {
  id: 'nonprofit-defaults',
  titleKey: 'RES.P.nonprofit_defaults',
  module: MODULE,
  list: {
    path: '/associations/catalogs/membership-types',
    columns: [
      ...cols('code', 'name'),
      col('has_voting_rights', 'bool'),
      col('requires_board_decision', 'bool'),
      col('is_active', 'bool'),
    ],
  },
  toolbar: [
    act('POST', 'RES.A.nonprofit_apply_defaults', '/associations/nonprofit/defaults', {
      fields: [
        rf.json('amounts'),
        rf.decimal('family_discount_percentage', { positive: true, max: 100 }),
        rf.bool('fund_templates'),
      ],
      showResult: true,
    }),
  ],
};

export const NONPROFIT_MEMBERS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.NONPROFIT_MEMBERS',
  tabs: [DIRECTORY_PANEL, DEFAULTS_PANEL],
};

/** Restricted funds (fondi vincolati / zweckgebundene Fonds): register, allocations and releases, and the campaign of the fee batches. */
const FUNDS_PANEL: ResourcePanelConfig = {
  id: 'nonprofit-funds',
  titleKey: 'RES.P.nonprofit_funds',
  module: MODULE,
  list: {
    path: '/associations/nonprofit/funds',
    columns: [
      ...cols('code', 'name'),
      tagCol('fund_type'),
      col('target_amount', 'decimal'),
      col('starts_on', 'date'),
      col('ends_on', 'date'),
      col('is_active', 'bool'),
    ],
  },
  create: act('POST', 'RES.A.nonprofit_new_fund', '/associations/nonprofit/funds', {
    fields: FUND_FIELDS,
  }),
  rowActions: [
    act('PUT', 'RES.ACTION.EDIT', '/associations/nonprofit/funds/{id}', {
      prefill: true,
      fields: FUND_FIELDS,
    }),
    act('POST', 'RES.A.nonprofit_fund_movement', '/associations/nonprofit/funds/{id}/movements', {
      fields: [
        req(rf.select('direction', FUND_DIRECTIONS)),
        req(rf.decimal('amount', { positive: true })),
        req(rf.date('moved_on', { notInFuture: true })),
        req(rf.text('description', { maxLength: 500 })),
      ],
    }),
  ],
};

const FUND_BALANCES_PANEL: ResourcePanelConfig = {
  id: 'nonprofit-fund-balances',
  titleKey: 'RES.P.nonprofit_fund_balances',
  module: MODULE,
  list: {
    path: '/associations/nonprofit/fund-balances',
    report: true,
    filters: [rf.integer('year', { min: 2000 })],
    columns: [],
  },
};

const FUND_MOVEMENTS_PANEL: ResourcePanelConfig = {
  id: 'nonprofit-fund-movements',
  titleKey: 'RES.P.nonprofit_fund_movements',
  module: MODULE,
  list: {
    path: '/associations/nonprofit/funds/{fund_id}/movements',
    scope: req(rf.uuid('fund_id')),
    columns: [
      tagCol('direction'),
      col('amount', 'decimal'),
      col('moved_on', 'date'),
      ...cols('description'),
    ],
  },
};

export const NONPROFIT_FUNDS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.NONPROFIT_FUNDS',
  tabs: [FUNDS_PANEL, FUND_BALANCES_PANEL, FUND_MOVEMENTS_PANEL],
};

/** Cumulative annual donor certificates (Spendenbescheinigung CH, ricevuta per erogazione liberale IT) and the communication to the Agenzia delle Entrate. */
const CERTIFICATE_PREVIEW_PANEL: ResourcePanelConfig = {
  id: 'nonprofit-certificate-preview',
  titleKey: 'RES.P.nonprofit_certificate_preview',
  module: MODULE,
  list: {
    path: '/associations/nonprofit/certificates/preview',
    filters: [rf.integer('year', { min: 2000 })],
    columns: [
      ...cols('donor_name', 'donations_count'),
      col('total_deductible_amount', 'decimal'),
      col('total_non_deductible_amount', 'decimal'),
      col('can_issue', 'bool'),
      col('missing_tax_code', 'bool'),
    ],
  },
  toolbar: [
    act('POST', 'RES.A.nonprofit_generate_certificates', '/associations/nonprofit/certificates', {
      fields: [
        req(rf.integer('year', { min: 2000, max: 2100 })),
        rf.date('issued_on', { notInFuture: true }),
      ],
      showResult: true,
    }),
    act('GET', 'RES.A.nonprofit_export_ade', '/associations/nonprofit/ade-donations/{year}', {
      fields: [req(rf.integer('year', { min: 2000, max: 2100 }))],
      download: true,
    }),
  ],
};

const CERTIFICATES_PANEL: ResourcePanelConfig = {
  id: 'nonprofit-certificates',
  titleKey: 'RES.P.nonprofit_certificates',
  module: MODULE,
  list: {
    path: '/associations/nonprofit/certificates',
    filters: [rf.integer('year', { min: 2000 })],
    columns: [
      ...cols('certificate_number'),
      col('fiscal_year'),
      tagCol('jurisdiction'),
      col('total_deductible_amount', 'decimal'),
      col('total_non_deductible_amount', 'decimal'),
      col('issued_on', 'date'),
      col('cancelled_at', 'datetime'),
    ],
  },
  rowActions: [
    act('GET', 'RES.A.download_pdf', '/associations/nonprofit/certificates/{id}/pdf', {
      download: true,
    }),
    act(
      'POST',
      'RES.A.nonprofit_cancel_certificate',
      '/associations/nonprofit/certificates/{id}/cancel',
      {
        fields: [req(rf.text('reason', { maxLength: 500 }))],
        danger: true,
        visible: (row) => row['cancelled_at'] === null || row['cancelled_at'] === undefined,
      },
    ),
  ],
};

export const NONPROFIT_CERTIFICATES_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.NONPROFIT_CERTIFICATES',
  tabs: [CERTIFICATE_PREVIEW_PANEL, CERTIFICATES_PANEL],
};

/** Statutory accounts: Swiss GAAP FER 21 and the Italian third sector statements (models A, B, C and D of the D.M. 5 marzo 2020) for the RUNTS. */
const FER21_PANEL: ResourcePanelConfig = {
  id: 'nonprofit-fer21',
  titleKey: 'RES.P.nonprofit_fer21',
  module: MODULE,
  list: {
    path: '/associations/nonprofit/statements/{year}/fer21',
    report: true,
    scope: yearScope(),
    columns: [],
  },
  toolbar: [
    act('GET', 'RES.A.nonprofit_fer21_csv', '/associations/nonprofit/statements/{year}/fer21/csv', {
      fields: [req(yearScope())],
      download: true,
    }),
    act('GET', 'RES.A.nonprofit_fer21_pdf', '/associations/nonprofit/statements/{year}/fer21/pdf', {
      fields: [req(yearScope())],
      download: true,
    }),
  ],
};

const RUNTS_PANEL: ResourcePanelConfig = {
  id: 'nonprofit-runts',
  titleKey: 'RES.P.nonprofit_runts',
  module: MODULE,
  list: {
    path: '/associations/statements/filings',
    columns: [
      ...cols('year'),
      tagCol('form'),
      tagCol('status'),
      col('filed_at', 'datetime'),
      ...cols('filing_reference'),
    ],
  },
  toolbar: [
    act('POST', 'RES.A.assoc_prepare_filing', '/associations/statements/{year}/filings', {
      fields: [
        req(yearScope()),
        req(rf.select('form', FILING_FORMS)),
        rf.text('reference', { maxLength: 255 }),
      ],
      showResult: true,
    }),
  ],
  rowActions: [
    act('GET', 'RES.A.assoc_filing_csv', '/associations/statement-filings/{id}/csv', {
      download: true,
    }),
    act('GET', 'RES.A.assoc_filing_pdf', '/associations/statement-filings/{id}/pdf', {
      download: true,
    }),
    act('POST', 'RES.A.assoc_mark_filed', '/associations/statement-filings/{id}/filed', {
      fields: [req(rf.text('reason', { labelKey: 'RES.F.filing_reference', maxLength: 500 }))],
      visible: whenIn('status', 'prepared'),
    }),
  ],
};

export const NONPROFIT_STATEMENTS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.NONPROFIT_STATEMENTS',
  tabs: [FER21_PANEL, RUNTS_PANEL],
};

export const NONPROFIT_PAGES: Readonly<Record<string, ResourcePageConfig>> = {
  NONPROFIT_MEMBERS_PAGE,
  NONPROFIT_FUNDS_PAGE,
  NONPROFIT_CERTIFICATES_PAGE,
  NONPROFIT_STATEMENTS_PAGE,
};
