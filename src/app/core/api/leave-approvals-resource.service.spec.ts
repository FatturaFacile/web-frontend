import { LeaveApprovalsResourceService } from './leave-approvals-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('LeaveApprovalsResourceService', LeaveApprovalsResourceService, [
  ['GET', '/leave-management/approvals/pending', '/leave-management/approvals/pending'],
  ['GET', '/leave-management/requests/{leave_request_id}', '/leave-management/requests/p1'],
  [
    'POST',
    '/leave-management/requests/{leave_request_id}/decisions',
    '/leave-management/requests/p1/decisions',
  ],
  ['GET', '/leave-management/approval-chains', '/leave-management/approval-chains'],
  ['POST', '/leave-management/approval-chains', '/leave-management/approval-chains'],
  ['PUT', '/leave-management/approval-chains/{id}', '/leave-management/approval-chains/p1'],
  ['DELETE', '/leave-management/approval-chains/{id}', '/leave-management/approval-chains/p1'],
]);
