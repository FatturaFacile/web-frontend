/** DTOs of the `FX_MARKET_RATES_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface MarketRate {
  id?: string;
  rate_date?: string;
  base_currency?: string;
  quote_currency?: string;
  tenor_days?: number;
  rate?: number;
  swap_points?: number;
  source?: string;
  is_manual?: boolean;
  tenant_id?: string | null;
}

export interface CreateMarketRateRequest {
  rate_date: string;
  base_currency: string;
  quote_currency: string;
  rate: number | string;
  tenor_days?: number;
  swap_points?: number | string;
}

export interface ImportMarketRatesRequest {
  source: 'ecb' | 'snb';
  rate_date: string;
  quotes: unknown;
}
