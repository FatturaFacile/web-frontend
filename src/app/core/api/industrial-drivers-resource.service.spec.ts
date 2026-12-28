import { IndustrialDriversResourceService } from './industrial-drivers-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('IndustrialDriversResourceService', IndustrialDriversResourceService, [
  ['GET', '/industrial-accounting/drivers', '/industrial-accounting/drivers'],
  ['POST', '/industrial-accounting/drivers', '/industrial-accounting/drivers'],
  ['PUT', '/industrial-accounting/drivers/{id}', '/industrial-accounting/drivers/p1'],
]);
