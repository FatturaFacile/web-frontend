import { req, ResourceField, rf } from '@shared';

/** Document recorded by hand in the open sezionale. */
export const REGISTER_ENTRY_FIELDS: readonly ResourceField[] = [
  req(rf.date('entry_date')),
  rf.date('document_date'),
  rf.text('document_number', { maxLength: 50 }),
  rf.select('document_kind', [
    'ordinary',
    'deferred',
    'credit_note',
    'debit_note',
    'self_invoice',
    'reverse_charge',
  ]),
  rf.text('document_type_code', { maxLength: 4 }),
  rf.lookup('contact_id', 'contacts'),
  rf.text('counterparty_name', { maxLength: 200 }),
  rf.text('counterparty_vat', { maxLength: 30 }),
  req(rf.decimal('taxable_amount', { min: 0 })),
  rf.decimal('vat_rate', { min: 0, max: 100 }),
  rf.decimal('vat_amount', { min: 0 }),
  rf.text('vat_nature', { maxLength: 6 }),
  rf.bool('apply_pro_rata'),
  rf.decimal('deduction_percentage', { min: 0, max: 100 }),
  rf.select('non_deductible_reason', ['pro_rata', 'art_19_bis_1', 'other']),
  rf.textarea('notes', { maxLength: 2000 }),
];

/** Operations that give the pro-rata of a year. */
export const PRO_RATA_FIELDS: readonly ResourceField[] = [
  req(rf.decimal('deductible_operations', { min: 0 })),
  req(rf.decimal('total_operations', { min: 0 })),
  rf.bool('definitive'),
];
