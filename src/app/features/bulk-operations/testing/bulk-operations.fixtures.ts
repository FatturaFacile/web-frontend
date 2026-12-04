import {
  BulkCatalog,
  BulkEntity,
  BulkImportUpload,
  BulkOperation,
  BulkPreview,
} from '../models/bulk-operations.models';

export const META = { current_page: 1, last_page: 1, per_page: 15, total: 1 };

export function operation(overrides: Partial<BulkOperation> = {}): BulkOperation {
  return {
    id: 'op-1',
    type: 'import',
    entity_type: 'customers',
    status: 'pending',
    total_rows: 100,
    processed_rows: 0,
    success_rows: 0,
    error_rows: 0,
    duplicate_rows: 0,
    progress_percent: 0,
    file_name: 'customers.csv',
    has_error_report: false,
    has_output_file: false,
    can_rollback: false,
    is_finished: false,
    options: null,
    summary: null,
    dry_run: null,
    failure_reason: null,
    started_at: null,
    completed_at: null,
    created_at: '2026-12-01T10:00:00Z',
    user: { id: 'u-1', name: 'Anna Rossi' },
    ...overrides,
  };
}

export const CUSTOMERS: BulkEntity = {
  key: 'customers',
  label_key: 'BULK.ENTITY.customers',
  importable: true,
  exportable: true,
  bulk_updatable: true,
  fields: [
    {
      name: 'name',
      label_key: 'BULK.FIELD.name',
      type: 'string',
      required: true,
      example: 'Acme SA',
      accepted_values: null,
      max_length: 120,
      bulk_updatable: false,
      filterable: true,
    },
    {
      name: 'vat_number',
      label_key: 'BULK.FIELD.vat_number',
      type: 'vat',
      required: false,
      example: 'CHE-123.456.789',
      accepted_values: null,
      max_length: 20,
      bulk_updatable: true,
      filterable: true,
    },
    {
      name: 'credit_limit',
      label_key: 'BULK.FIELD.credit_limit',
      type: 'decimal',
      required: false,
      example: '1000',
      accepted_values: null,
      max_length: null,
      bulk_updatable: true,
      filterable: false,
    },
    {
      name: 'is_active',
      label_key: 'BULK.FIELD.is_active',
      type: 'boolean',
      required: false,
      example: '1',
      accepted_values: null,
      max_length: null,
      bulk_updatable: true,
      filterable: true,
    },
  ],
  dedupe_keys: [{ code: 'vat', label_key: 'BULK.DEDUPE.vat', fields: ['vat_number'] }],
};

export const INVOICES: BulkEntity = {
  key: 'invoices',
  label_key: 'BULK.ENTITY.invoices',
  importable: false,
  exportable: true,
  bulk_updatable: false,
  fields: [
    {
      name: 'number',
      label_key: 'BULK.FIELD.number',
      type: 'string',
      required: true,
      example: null,
      accepted_values: null,
      max_length: null,
      bulk_updatable: false,
      filterable: true,
    },
  ],
  dedupe_keys: [],
};

export const CATALOG: BulkCatalog = {
  entities: [CUSTOMERS, INVOICES],
  dedupe_strategies: ['skip', 'update_existing', 'create_duplicate', 'flag_for_review'],
  update_modes: ['merge_non_empty', 'overwrite'],
  delimiters: [',', ';', '\t', '|'],
  encodings: ['UTF-8', 'ISO-8859-1', 'Windows-1252'],
  normalizers: [
    { code: 'trim', applies_to: ['*'] },
    { code: 'vat_format', applies_to: ['vat'] },
    { code: 'iban_format', applies_to: ['iban'] },
  ],
  bulk_update_modes: [
    'set',
    'clear',
    'increase_percent',
    'decrease_percent',
    'increase_amount',
    'decrease_amount',
  ],
};

export function upload(overrides: Partial<BulkImportUpload> = {}): BulkImportUpload {
  return {
    ...operation(),
    file: {
      name: 'customers.csv',
      size: 2048,
      delimiter: ';',
      encoding: 'UTF-8',
      headers: ['Ragione sociale', 'Partita IVA', 'Note'],
      total_rows: 100,
    },
    suggested_mapping: { 'Ragione sociale': 'name', 'Partita IVA': 'vat_number', Note: null },
    ...overrides,
  };
}

export function preview(overrides: Partial<BulkPreview> = {}): BulkPreview {
  return {
    columns: [
      { column: 'Ragione sociale', field: 'name' },
      { column: 'Partita IVA', field: 'vat_number' },
    ],
    rows: [
      {
        row_number: 2,
        status: 'valid',
        raw: { 'Ragione sociale': 'Acme', 'Partita IVA': 'CHE123456789' },
        normalized: { name: 'Acme', vat_number: 'CHE-123.456.789' },
        issues: [],
        duplicate_of: null,
      },
      {
        row_number: 3,
        status: 'error',
        raw: { 'Ragione sociale': '', 'Partita IVA': 'x' },
        normalized: {},
        issues: [
          {
            column: 'Ragione sociale',
            field: 'name',
            code: 'required',
            severity: 'error',
            message: 'Name is required.',
          },
        ],
        duplicate_of: null,
      },
      {
        row_number: 4,
        status: 'duplicate',
        raw: { 'Ragione sociale': 'Beta', 'Partita IVA': 'CHE111222333' },
        normalized: {},
        issues: [],
        duplicate_of: 'c-9',
      },
    ],
    summary: { checked: 3, valid: 1, warnings: 0, errors: 1, duplicates: 1 },
    dry_run: null,
    operation: operation({ id: 'op-1' }),
    ...overrides,
  };
}
