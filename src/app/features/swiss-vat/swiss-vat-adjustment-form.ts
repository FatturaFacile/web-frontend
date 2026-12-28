import { req, ResourceField, rf } from '@shared';

/** Edit form of a draft input tax adjustment. */
export const ADJUSTMENT_FIELDS: readonly ResourceField[] = [
  req(
    rf.select('adjustment_type', [
      'autoconsumo',
      'degrassazione',
      'mixed_use_reduction',
      'subsidy_reduction',
    ]),
  ),
  req(rf.date('effective_date')),
  rf.select('asset_category', ['movable', 'real_estate', 'service', 'general']),
  req(rf.text('description', { maxLength: 255 })),
  rf.text('reference_document', { maxLength: 100 }),
  rf.decimal('original_cost_chf', { positive: true }),
  rf.decimal('original_vat_rate', { min: 0, max: 100 }),
  rf.integer('years_elapsed', { min: 0, max: 30 }),
  rf.decimal('private_or_exempt_ratio', { min: 0, max: 100 }),
  rf.decimal('adjustment_amount_chf', { positive: true }),
  rf.textarea('notes', { maxLength: 2000 }),
];
