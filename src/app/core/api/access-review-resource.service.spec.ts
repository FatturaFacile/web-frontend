import { AccessReviewResourceService } from './access-review-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('AccessReviewResourceService', AccessReviewResourceService, [
  ['GET', '/settings/access-review', '/settings/access-review'],
  ['GET', '/settings/audit-logs/archive', '/settings/audit-logs/archive'],
]);
