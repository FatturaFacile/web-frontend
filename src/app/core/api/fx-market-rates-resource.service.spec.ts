import { FxMarketRatesResourceService } from './fx-market-rates-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('FxMarketRatesResourceService', FxMarketRatesResourceService, [
  ['GET', '/fx-hedging/market-rates', '/fx-hedging/market-rates'],
  ['POST', '/fx-hedging/market-rates', '/fx-hedging/market-rates'],
  ['DELETE', '/fx-hedging/market-rates/{id}', '/fx-hedging/market-rates/p1'],
  ['POST', '/fx-hedging/market-rates/import', '/fx-hedging/market-rates/import'],
]);
