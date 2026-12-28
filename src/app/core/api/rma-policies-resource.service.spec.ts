import { RmaPoliciesResourceService } from './rma-policies-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('RmaPoliciesResourceService', RmaPoliciesResourceService, [
  ['GET', '/rma-engine/policies', '/rma-engine/policies'],
  ['PUT', '/rma-engine/policies', '/rma-engine/policies'],
]);
