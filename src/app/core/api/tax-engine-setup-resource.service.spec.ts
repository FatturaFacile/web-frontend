import { TaxEngineSetupResourceService } from './tax-engine-setup-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('TaxEngineSetupResourceService', TaxEngineSetupResourceService, [
  ['GET', '/tax-engine/jurisdictions', '/tax-engine/jurisdictions'],
  ['POST', '/tax-engine/rate-versions', '/tax-engine/rate-versions'],
  ['POST', '/tax-engine/exchange-rates', '/tax-engine/exchange-rates'],
  ['POST', '/tax-engine/validate-vat', '/tax-engine/validate-vat'],
  ['GET', '/tax-engine/rules-matrix', '/tax-engine/rules-matrix'],
  ['POST', '/tax-engine/rules-matrix', '/tax-engine/rules-matrix'],
  ['POST', '/tax-engine/transactions', '/tax-engine/transactions'],
  ['POST', '/tax-engine/peppol-xml', '/tax-engine/peppol-xml'],
]);
