import { SwissFiscalToolsResourceService } from './swiss-fiscal-tools-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('SwissFiscalToolsResourceService', SwissFiscalToolsResourceService, [
  ['GET', '/swiss-fiscal/vat-rates', '/swiss-fiscal/vat-rates'],
  ['POST', '/swiss-fiscal/camt054', '/swiss-fiscal/camt054'],
]);
