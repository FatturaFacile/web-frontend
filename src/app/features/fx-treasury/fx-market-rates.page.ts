import { FxMarketRatesResourceService } from '@core/api/fx-market-rates-resource.service';
import { act, col, cols, ResourcePageConfig, ResourceRow, rf, req, tagCol } from '@shared';

/** Spot rates and swap points used to value the FX hedges: manual entries and ECB or SNB imports. */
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
  ],
};
