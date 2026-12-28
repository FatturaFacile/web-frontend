import { FxMarketRatesResourceService } from './fx-market-rates-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('FxMarketRatesResourceService', FxMarketRatesResourceService, [
  ['GET', '/fx-hedging/market-rates', '/fx-hedging/market-rates'],
  ['POST', '/fx-hedging/market-rates', '/fx-hedging/market-rates'],
  ['DELETE', '/fx-hedging/market-rates/{id}', '/fx-hedging/market-rates/p1'],
  ['POST', '/fx-hedging/market-rates/import', '/fx-hedging/market-rates/import'],
  ['GET', '/fx-hedging/cash-pools', '/fx-hedging/cash-pools'],
  ['GET', '/fx-hedging/cash-pools/{id}', '/fx-hedging/cash-pools/p1'],
  ['GET', '/fx-hedging/cash-pools/{id}/liquidations', '/fx-hedging/cash-pools/p1/liquidations'],
  ['PUT', '/fx-hedging/cash-pools/{id}', '/fx-hedging/cash-pools/p1'],
  [
    'PUT',
    '/fx-hedging/cash-pools/{id}/participants/{participantId}',
    '/fx-hedging/cash-pools/p1/participants/p2',
  ],
]);
