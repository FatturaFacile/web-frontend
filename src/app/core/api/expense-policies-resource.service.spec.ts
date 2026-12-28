import { ExpensePoliciesResourceService } from './expense-policies-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('ExpensePoliciesResourceService', ExpensePoliciesResourceService, [
  ['GET', '/expense-management/policies', '/expense-management/policies'],
]);
