import { ExpensePoliciesResourceService } from '@core/api/expense-policies-resource.service';
import { col, cols, ResourcePageConfig, tagCol } from '@shared';
import { EXPENSE_MANAGEMENT_MODULE } from './expense-management.util';

/** Expense policies in force with their limits (read only: the API has no endpoint to change them). */
export const EXPENSE_POLICIES_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.EXPENSE_POLICIES',
  api: ExpensePoliciesResourceService,
  tabs: [
    {
      id: 'expense-policies',
      titleKey: 'RES.P.expense_policies',
      module: EXPENSE_MANAGEMENT_MODULE,
      list: {
        path: '/expense-management/policies',
        columns: [
          ...cols('code', 'name'),
          tagCol('jurisdiction'),
          col('is_active', 'bool'),
          col('receipt_threshold', 'decimal'),
          col('mileage_rate_per_km', 'decimal'),
          col('per_diem_daily_limit', 'decimal'),
          col('duplicate_detection', 'bool'),
          col('block_non_traceable', 'bool'),
        ],
      },
    },
  ],
};
