import { PlanningHolidaysResourceService } from './planning-holidays-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('PlanningHolidaysResourceService', PlanningHolidaysResourceService, [
  ['GET', '/resource-planning/holidays', '/resource-planning/holidays'],
  ['GET', '/resource-planning/local-holidays', '/resource-planning/local-holidays'],
  ['POST', '/resource-planning/local-holidays', '/resource-planning/local-holidays'],
  ['DELETE', '/resource-planning/local-holidays/{id}', '/resource-planning/local-holidays/p1'],
  ['GET', '/resource-planning/capacity/snapshots', '/resource-planning/capacity/snapshots'],
  [
    'POST',
    '/resource-planning/capacity/snapshots/recalculate',
    '/resource-planning/capacity/snapshots/recalculate',
  ],
  ['GET', '/resource-planning/allocations', '/resource-planning/allocations'],
  [
    'GET',
    '/resource-planning/allocations/{id}/actuals',
    '/resource-planning/allocations/p1/actuals',
  ],
]);
