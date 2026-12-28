import { ItalianVatSectionsResourceService } from './italian-vat-sections-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('ItalianVatSectionsResourceService', ItalianVatSectionsResourceService, [
  ['GET', '/italian-vat/sections', '/italian-vat/sections'],
  ['POST', '/italian-vat/sections', '/italian-vat/sections'],
  ['PUT', '/italian-vat/sections/{id}', '/italian-vat/sections/p1'],
  ['POST', '/italian-vat/receipts/by-rate', '/italian-vat/receipts/by-rate'],
  [
    'POST',
    '/italian-vat/register-bridge/corrispettivi',
    '/italian-vat/register-bridge/corrispettivi',
  ],
  ['GET', '/italian-vat/plafond/exporter', '/italian-vat/plafond/exporter'],
  ['POST', '/italian-vat/plafond/exporter/evaluate', '/italian-vat/plafond/exporter/evaluate'],
]);
