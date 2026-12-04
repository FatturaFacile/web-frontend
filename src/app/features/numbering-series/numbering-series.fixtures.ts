import { NumberingDocumentType, NumberingSeries } from '@core';

export const series = (overrides: Partial<NumberingSeries> = {}): NumberingSeries => ({
  id: 'series-1',
  document_type: 'invoice',
  fiscal_year: 2027,
  prefix: 'FT/A-',
  padding: 4,
  last_number: 7,
  next_number: 8,
  next_document_number: 'FT/A-2027-0008',
  in_use: true,
  updated_at: '2027-02-01T10:00:00+00:00',
  ...overrides,
});

export const documentTypes = (): NumberingDocumentType[] => [
  { document_type: 'invoice', default_prefix: 'INV-' },
  { document_type: 'proforma', default_prefix: 'PF-' },
  { document_type: 'credit_note', default_prefix: 'CN-' },
];
