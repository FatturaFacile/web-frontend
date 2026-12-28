import { HcmDossierResourceService } from '@core/api/hcm-dossier-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol, whenIn } from '@shared';

const MODULE = 'hr';

const PERMIT_TYPES = [
  'Permit_G_CrossBorder',
  'Permit_L_ShortTerm',
  'Permit_B_Residence',
  'Permit_C_Settlement',
] as const;
const CROSS_BORDER_REGIMES = [
  'NotApplicable',
  'OldFrontaliere_Pre17July2023',
  'NewFrontaliere_Post17July2023',
] as const;

const DOSSIER_FIELDS = [
  req(rf.text('first_name', { maxLength: 100 })),
  req(rf.text('last_name', { maxLength: 100 })),
  req(rf.text('work_email', { maxLength: 180 })),
  rf.text('employee_number', { maxLength: 60 }),
  rf.text('nationality', { maxLength: 2 }),
  rf.date('hire_date'),
  rf.text('tax_residency_country', { maxLength: 2 }),
  rf.text('domicile_address', { maxLength: 255 }),
  rf.text('domicile_postal_code', { maxLength: 20 }),
  rf.text('domicile_city', { maxLength: 120 }),
  rf.text('domicile_municipality_code', { maxLength: 20 }),
  rf.bool('is_within_20km_border_zone'),
  rf.text('marital_status', { maxLength: 32 }),
  rf.integer('dependent_children_count', { min: 0, max: 30 }),
  rf.text('swiss_ahv_number', { maxLength: 16 }),
  rf.text('italian_codice_fiscale', { maxLength: 16 }),
  rf.text('iban', { maxLength: 34 }),
  rf.text('bic_swift', { maxLength: 20 }),
  rf.text('bank_name', { maxLength: 120 }),
  rf.textarea('reason', { maxLength: 500 }),
];

const PERMIT_FIELDS = [
  req(rf.select('permit_type', PERMIT_TYPES)),
  rf.text('permit_number', { maxLength: 60 }),
  rf.text('issuing_canton', { maxLength: 4 }),
  rf.date('issue_date'),
  rf.date('permit_expiry_date', { notBefore: 'issue_date', strictlyAfter: true }),
  rf.date('renewal_submitted_at'),
  rf.select('cross_border_regime', CROSS_BORDER_REGIMES),
  rf.date('first_cross_border_employment_date'),
  rf.bool('weekly_return_confirmed'),
  rf.decimal('remote_work_days_cap_percent', { min: 0, max: 100 }),
  rf.integer('annual_working_days_baseline', { min: 1, max: 366 }),
];

/** Employee dossiers with permits and telework, the split payslip batches, the change requests and the border zone. */
export const HCM_DOSSIER_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.HCM_DOSSIER',
  api: HcmDossierResourceService,
  tabs: [
    {
      id: 'dossiers',
      titleKey: 'RES.P.hcm_dossiers',
      module: MODULE,
      detailPath: '/hcm/employees/{id}',
      list: {
        path: '/hcm/employees',
        columns: [
          ...cols('employee_code', 'first_name', 'last_name', 'work_email'),
          tagCol('status'),
          col('is_within_20km_border_zone', 'bool'),
        ],
        filters: [rf.text('search')],
      },
      create: act('POST', 'RES.A.new_hcm_dossier', '/hcm/employees', { fields: DOSSIER_FIELDS }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/hcm/employees/{id}', {
          fields: DOSSIER_FIELDS.map((field) => ({ ...field, required: false })),
          prefill: true,
        }),
        act('GET', 'RES.A.hcm_history', '/hcm/employees/{id}/history', { showResult: true }),
        act('GET', 'RES.A.hcm_documents', '/hcm/employees/{id}/documents', { showResult: true }),
        act('GET', 'RES.A.hcm_permit_profile', '/hcm/employees/{id}/permit-profile', {
          showResult: true,
        }),
        act('PUT', 'RES.A.save_permit_profile', '/hcm/employees/{id}/permit-profile', {
          fields: PERMIT_FIELDS,
        }),
        act('GET', 'RES.A.remote_work_summary', '/hcm/employees/{id}/remote-work-summary', {
          showResult: true,
        }),
        act('POST', 'RES.A.add_remote_work_day', '/hcm/employees/{id}/remote-work-logs', {
          fields: [
            req(rf.date('work_date')),
            rf.decimal('day_fraction', { min: 0.1, max: 1 }),
            rf.textarea('notes', { maxLength: 500 }),
          ],
        }),
        act('DELETE', 'RES.A.archive_hcm_dossier', '/hcm/employees/{id}', {
          confirm: true,
          danger: true,
        }),
      ],
    },
    {
      id: 'payslip-batches',
      titleKey: 'RES.P.payslip_batches',
      module: MODULE,
      detailPath: '/hcm/payslip-batches/{id}',
      list: {
        path: '/hcm/payslip-batches',
        columns: [
          ...cols('original_filename', 'document_type', 'period_year', 'period_month'),
          ...cols('total_pages', 'matched_pages', 'unmatched_pages'),
          tagCol('status'),
          col('created_at', 'datetime'),
        ],
      },
      create: act('POST', 'RES.A.split_payslips', '/hcm/payslip-batches/split-and-publish', {
        fields: [
          req(rf.file('file')),
          rf.select('document_type', [
            'Payslip_Cedolino',
            'IT_CertificazioneUnica_CU',
            'CH_Lohnausweis',
          ]),
          req(rf.integer('period_year', { min: 2000, max: 2100 })),
          rf.integer('period_month', { min: 1, max: 12 }),
        ],
        showResult: true,
      }),
      rowActions: [
        act('POST', 'RES.A.assign_payslip_page', '/hcm/payslip-batches/{id}/assign-unmatched', {
          fields: [req(rf.integer('page', { min: 1 })), req(rf.lookup('employee_id', 'employees'))],
          visible: (row) => Number(row['unmatched_pages']) > 0,
        }),
      ],
    },
    {
      id: 'change-requests',
      titleKey: 'RES.P.profile_change_requests',
      module: MODULE,
      list: {
        path: '/hcm/change-requests',
        columns: [
          ...cols('employee_name', 'field_group'),
          tagCol('status'),
          col('created_at', 'datetime'),
          ...cols('rejection_reason'),
        ],
      },
      rowActions: [
        act('POST', 'RES.A.review_change_request', '/hcm/change-requests/{id}/review', {
          fields: [
            req(rf.select('status', ['approved', 'rejected'])),
            rf.textarea('rejection_reason', { maxLength: 500 }),
          ],
          visible: whenIn('status', 'pending'),
        }),
      ],
    },
    {
      id: 'border-municipalities',
      titleKey: 'RES.P.border_municipalities',
      module: MODULE,
      list: {
        path: '/hcm/reference/border-municipalities',
        columns: cols('istat_code', 'municipality_name', 'province_code', 'canton_code'),
        filters: [rf.text('search')],
      },
    },
  ],
};
