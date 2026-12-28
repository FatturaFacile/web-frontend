import { PrintLogosResourceService } from './print-logos-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('PrintLogosResourceService', PrintLogosResourceService, [
  [
    'GET',
    '/print-templates/letterhead-profiles/logos',
    '/print-templates/letterhead-profiles/logos',
  ],
  [
    'POST',
    '/print-templates/letterhead-profiles/logos',
    '/print-templates/letterhead-profiles/logos',
  ],
  [
    'DELETE',
    '/print-templates/letterhead-profiles/logos/{name}',
    '/print-templates/letterhead-profiles/logos/p1',
  ],
]);
