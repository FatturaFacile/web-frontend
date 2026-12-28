import { SubscriptionsIndexationResourceService } from '@core/api/subscriptions-indexation-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

const MODULE = 'subscriptions';
const INDEX_TYPES = ['istat_foi', 'lik'] as const;

/** Inflation indexation of the subscription contracts: ISTAT FOI and Swiss LIK indices and the applied adjustments. */
export const SUBSCRIPTIONS_INDEXATION_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.SUBSCRIPTIONS_INDEXATION',
  api: SubscriptionsIndexationResourceService,
  tabs: [
    {
      id: 'indices',
      titleKey: 'RES.P.inflation_indices',
      module: MODULE,
      list: {
        path: '/subscriptions/indexation/indices',
        columns: [
          tagCol('index_type'),
          ...cols('reference_month'),
          col('index_value', 'decimal'),
          ...cols('base_period', 'source'),
        ],
        filters: [rf.select('index_type', INDEX_TYPES)],
      },
      create: act('POST', 'RES.A.new_inflation_index', '/subscriptions/indexation/indices', {
        fields: [
          req(rf.select('index_type', INDEX_TYPES)),
          req(rf.text('reference_month', { maxLength: 10 })),
          req(rf.decimal('index_value', { positive: true })),
          rf.text('base_period', { maxLength: 30 }),
          rf.text('source', { maxLength: 120 }),
        ],
      }),
    },
    {
      id: 'adjustments',
      titleKey: 'RES.P.indexation_adjustments',
      module: MODULE,
      list: {
        path: '/subscriptions/indexation/adjustments',
        columns: [
          ...cols('subscription_id'),
          tagCol('index_type'),
          ...cols('base_month', 'reference_month'),
          col('variation_pct', 'decimal'),
          col('applied_pct', 'decimal'),
          col('old_recurring_amount', 'decimal'),
          col('new_recurring_amount', 'decimal'),
          col('effective_date', 'date'),
        ],
      },
      toolbar: [
        act('POST', 'RES.A.process_indexation', '/subscriptions/indexation/process', {
          fields: [rf.date('as_of')],
          showResult: true,
        }),
      ],
    },
    {
      id: 'contracts',
      titleKey: 'RES.P.indexed_contracts',
      module: MODULE,
      detailPath: '/sub/contracts/{id}',
      list: {
        path: '/sub/contracts',
        columns: [...cols('contract_number', 'customer_id'), tagCol('status')],
      },
      rowActions: [
        act('PUT', 'RES.A.configure_indexation', '/sub/contracts/{id}/indexation', {
          fields: [
            req(rf.select('indexation_type', INDEX_TYPES)),
            rf.decimal('indexation_ratio_pct', { min: 0 }),
            rf.decimal('indexation_cap_pct', { min: 0 }),
            rf.text('indexation_base_month', { maxLength: 7 }),
            rf.date('next_indexation_date'),
          ],
        }),
        act('GET', 'RES.A.preview_indexation', '/sub/contracts/{id}/indexation/preview', {
          showResult: true,
        }),
        act('POST', 'RES.A.apply_indexation', '/sub/contracts/{id}/indexation/apply', {
          fields: [rf.date('effective_date')],
        }),
      ],
    },
  ],
};
