import { ResourceField, rf } from '@shared';

/** Details of an effect that can still change while it is in the vault. */
export const EFFECT_DETAIL_FIELDS: readonly ResourceField[] = [
  rf.text('payment_place', { maxLength: 120 }),
  rf.text('domicile_bank_name', { maxLength: 120 }),
  rf.text('abi', { maxLength: 5 }),
  rf.text('cab', { maxLength: 5 }),
  rf.text('iban', { maxLength: 34 }),
  rf.text('swiss_iid', { maxLength: 5 }),
  rf.text('bic', { maxLength: 11 }),
  rf.text('drawer_name', { maxLength: 140 }),
  rf.text('drawee_name', { maxLength: 140 }),
  rf.text('payee_name', { maxLength: 140 }),
  rf.decimal('stamp_duty_declared', { min: 0, max: 9_999_999 }),
  rf.integer('value_days', { min: 0, max: 30 }),
  rf.lookup('bank_account_id', 'bankAccounts'),
  rf.textarea('notes', { maxLength: 2000 }),
];
