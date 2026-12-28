import { AnalyticalDriversResourceService } from './analytical-drivers-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('AnalyticalDriversResourceService', AnalyticalDriversResourceService, [
  ['GET', '/analytical/drivers', '/analytical/drivers'],
  ['POST', '/analytical/drivers', '/analytical/drivers'],
  ['GET', '/analytical/drivers/{id}/values', '/analytical/drivers/p1/values'],
  ['PUT', '/analytical/drivers/{id}/values', '/analytical/drivers/p1/values'],
  ['PUT', '/analytical/drivers/{id}', '/analytical/drivers/p1'],
  ['DELETE', '/analytical/drivers/{id}', '/analytical/drivers/p1'],
  ['GET', '/analytical/centers', '/analytical/centers'],
  ['GET', '/analytical/centers/{id}/ancestors', '/analytical/centers/p1/ancestors'],
  ['GET', '/analytical/centers/{id}/descendants', '/analytical/centers/p1/descendants'],
]);
