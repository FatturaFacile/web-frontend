import { act, cols, req, ResourcePanelConfig, rf, tagCol } from '@shared';

/** Manual adjustments of a closed run: they can only be read. */
export const MANUAL_ADJUSTMENTS_READONLY_PANEL: ResourcePanelConfig = {
  id: 'manual-adjustments',
  titleKey: 'RES.P.manual_adjustments',
  module: 'intercompany',
  list: {
    path: '/intercompany/runs/{runId}/manual-adjustments',
    columns: [...cols('reference', 'reason', 'amount'), tagCol('status')],
  },
};

/** Manual adjustments of an open run: balanced entries added to the automatic eliminations. */
export const MANUAL_ADJUSTMENTS_PANEL: ResourcePanelConfig = {
  ...MANUAL_ADJUSTMENTS_READONLY_PANEL,
  create: act(
    'POST',
    'RES.A.new_manual_adjustment',
    '/intercompany/runs/{runId}/manual-adjustments',
    {
      fields: [
        req(rf.text('reference', { maxLength: 120 })),
        req(rf.textarea('reason', { maxLength: 500 })),
        req(
          rf.lines('lines', [
            rf.uuid('entity_tenant_id'),
            req(rf.text('account_code', { maxLength: 40 })),
            rf.text('account_name', { maxLength: 190 }),
            req(
              rf.select('account_type', [
                'asset',
                'wip',
                'liability',
                'equity',
                'revenue',
                'cogs',
                'expense',
              ]),
            ),
            rf.decimal('debit', { min: 0 }),
            rf.decimal('credit', { min: 0 }),
          ]),
        ),
      ],
    },
  ),
  rowActions: [
    act('DELETE', 'RES.A.void_manual_adjustment', '/intercompany/manual-adjustments/{id}', {
      confirm: true,
      danger: true,
      visible: (row) => row['status'] !== 'void',
    }),
  ],
};
