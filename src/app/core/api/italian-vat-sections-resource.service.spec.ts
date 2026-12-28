import { ItalianVatSectionsResourceService } from './italian-vat-sections-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('ItalianVatSectionsResourceService', ItalianVatSectionsResourceService, [
  ['GET', '/italian-vat/sections', '/italian-vat/sections'],
  ['POST', '/italian-vat/sections', '/italian-vat/sections'],
  ['PUT', '/italian-vat/sections/{id}', '/italian-vat/sections/p1'],
]);
