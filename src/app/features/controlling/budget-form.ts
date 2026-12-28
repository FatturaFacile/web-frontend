import { req, ResourceField, rf } from '@shared';

/** Header of a draft budget. */
export const BUDGET_FIELDS: readonly ResourceField[] = [
  req(rf.text('code', { maxLength: 40 })),
  req(rf.text('name', { maxLength: 160 })),
  req(rf.integer('fiscal_year', { min: 2000, max: 2100 })),
  rf.select('plan_type', ['annual_budget', 'rolling_forecast', 'what_if_scenario']),
  rf.text('currency_code', { maxLength: 3 }),
  rf.integer('cutoff_month', { min: 1, max: 12 }),
  rf.textarea('notes'),
];
