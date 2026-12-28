import { RmaPoliciesResourceService } from '@core/api/rma-policies-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req } from '@shared';
import { RMA_MODULE } from './rma.util';

const POLICY_FIELDS = [
  rf.uuid('legal_entity_id'),
  req(rf.select('fiscal_country', ['IT', 'CH'])),
  req(rf.integer('return_window_days', { min: 0, max: 730 })),
  req(rf.integer('warranty_months', { min: 0, max: 120 })),
  rf.decimal('restocking_fee_percent', { min: 0, max: 100 }),
  rf.text('default_carrier_code', { maxLength: 40 }),
  rf.bool('require_lot_match'),
  rf.bool('is_active', { defaultValue: true }),
];

/** Return window, warranty and restocking fee applied by the RMA engine to each fiscal country and legal entity. */
export const RMA_POLICIES_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.RMA_POLICIES',
  api: RmaPoliciesResourceService,
  tabs: [
    {
      id: 'policies',
      titleKey: 'RES.P.rma_policies',
      module: RMA_MODULE,
      list: {
        path: '/rma-engine/policies',
        columns: [
          ...cols('fiscal_country', 'return_window_days', 'warranty_months'),
          col('restocking_fee_percent', 'decimal'),
          ...cols('default_carrier_code'),
          col('require_lot_match', 'bool'),
          col('is_active', 'bool'),
        ],
      },
      // The endpoint upserts the policy of the fiscal country and legal entity.
      create: act('PUT', 'RES.A.save_rma_policy', '/rma-engine/policies', {
        fields: POLICY_FIELDS,
      }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/rma-engine/policies', {
          fields: POLICY_FIELDS,
          prefill: true,
        }),
      ],
    },
  ],
};
