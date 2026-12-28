import { FxMarketRatesResourceService } from '@core/api/fx-market-rates-resource.service';
import { act, col, cols, ResourcePageConfig, ResourceRow, rf, req, tagCol } from '@shared';

const CASH_POOL_FIELDS = [
  rf.text('pool_code', { maxLength: 40 }),
  req(rf.text('pool_name', { maxLength: 160 })),
  req(rf.uuid('group_holding_company_id')),
  req(rf.text('currency', { maxLength: 3 })),
  req(rf.lookup('header_master_account_id', 'bankAccounts')),
  req(
    rf.select('pooling_type', ['physical_zero_balancing', 'target_balancing', 'notional_pooling']),
  ),
  rf.decimal('target_balance_amount', {
    min: 0,
    requiredIf: { field: 'pooling_type', value: 'target_balancing' },
  }),
  rf.select('day_count_convention', ['act_360', 'act_365', 'thirty_360']),
  rf.select('safe_harbour_enforcement', ['warn', 'block']),
  rf.json('intercompany_lending_rate_rule'),
  rf.json('intercompany_borrowing_rate_rule'),
];

/** The company and the bank account of a participant cannot change; its id is in the detail of the pool. */
const PARTICIPANT_FIELDS = [
  req(rf.uuid('participantId', { labelKey: 'RES.F.participant_id' })),
  rf.uuid('intercompany_current_account_id'),
  rf.text('jurisdiction', { maxLength: 2 }),
  rf.decimal('target_floor'),
  rf.decimal('target_ceiling'),
  rf.bool('is_active', { defaultValue: true }),
];

const isOpenPool = (row: ResourceRow): boolean => row['status'] !== 'closed';

/** Spot rates and swap points used to value the FX hedges: manual entries and ECB or SNB imports; with the cash pools that use them. */
export const FX_MARKET_RATES_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.FX_MARKET_RATES',
  api: FxMarketRatesResourceService,
  tabs: [
    {
      id: 'market-rates',
      titleKey: 'RES.P.fx_market_rates',
      module: 'treasury',
      list: {
        path: '/fx-hedging/market-rates',
        columns: [
          col('rate_date', 'date'),
          ...cols('base_currency', 'quote_currency', 'tenor_days'),
          col('rate', 'decimal'),
          col('swap_points', 'decimal'),
          tagCol('source'),
        ],
      },
      create: act('POST', 'RES.A.new_market_rate', '/fx-hedging/market-rates', {
        fields: [
          req(rf.date('rate_date')),
          req(rf.text('base_currency', { maxLength: 3 })),
          req(rf.text('quote_currency', { maxLength: 3 })),
          req(rf.decimal('rate', { positive: true })),
          rf.integer('tenor_days', { min: 0 }),
          rf.decimal('swap_points'),
        ],
      }),
      toolbar: [
        act('POST', 'RES.A.import_market_rates', '/fx-hedging/market-rates/import', {
          fields: [
            req(rf.select('source', ['ecb', 'snb'])),
            req(rf.date('rate_date')),
            req(rf.json('quotes')),
          ],
          showResult: true,
        }),
      ],
      rowActions: [
        act('DELETE', 'RES.ACTION.DELETE', '/fx-hedging/market-rates/{id}', {
          confirm: true,
          danger: true,
          visible: (row: ResourceRow) => row['is_manual'] === true,
        }),
      ],
    },
    {
      id: 'cash-pools',
      titleKey: 'RES.P.fx_cash_pools',
      module: 'treasury',
      detailPath: '/fx-hedging/cash-pools/{id}',
      list: {
        path: '/fx-hedging/cash-pools',
        columns: [
          ...cols('pool_code', 'pool_name', 'currency'),
          tagCol('pooling_type'),
          col('target_balance_amount', 'decimal'),
          col('lending_rate', 'decimal'),
          col('borrowing_rate', 'decimal'),
          tagCol('status'),
        ],
      },
      rowActions: [
        act('GET', 'RES.A.pool_liquidations', '/fx-hedging/cash-pools/{id}/liquidations', {
          showResult: true,
        }),
        act('PUT', 'RES.ACTION.EDIT', '/fx-hedging/cash-pools/{id}', {
          fields: CASH_POOL_FIELDS,
          prefill: true,
          visible: isOpenPool,
        }),
        act(
          'PUT',
          'RES.A.edit_pool_participant',
          '/fx-hedging/cash-pools/{id}/participants/{participantId}',
          { fields: PARTICIPANT_FIELDS, visible: isOpenPool },
        ),
      ],
    },
  ],
};
