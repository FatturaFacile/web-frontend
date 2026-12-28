import { AnalyticsAdminResourceService } from './analytics-admin-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('AnalyticsAdminResourceService', AnalyticsAdminResourceService, [
  ['GET', '/analytics/designed-reports', '/analytics/designed-reports'],
  ['GET', '/analytics/designed-reports/{id}/pivot', '/analytics/designed-reports/p1/pivot'],
  ['GET', '/analytics/dss/admin/reconciliation', '/analytics/dss/admin/reconciliation'],
  ['POST', '/analytics/dss/admin/consolidate', '/analytics/dss/admin/consolidate'],
]);
