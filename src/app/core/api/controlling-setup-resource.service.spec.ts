import { ControllingSetupResourceService } from './controlling-setup-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('ControllingSetupResourceService', ControllingSetupResourceService, [
  ['GET', '/controlling/cost-centers', '/controlling/cost-centers'],
  ['POST', '/controlling/cost-centers', '/controlling/cost-centers'],
  ['PUT', '/controlling/cost-centers/{id}', '/controlling/cost-centers/p1'],
  ['DELETE', '/controlling/cost-centers/{id}', '/controlling/cost-centers/p1'],
  ['GET', '/controlling/jobs', '/controlling/jobs'],
  ['POST', '/controlling/jobs', '/controlling/jobs'],
  ['PUT', '/controlling/jobs/{id}', '/controlling/jobs/p1'],
  ['DELETE', '/controlling/jobs/{id}', '/controlling/jobs/p1'],
  ['GET', '/controlling/allocation-rules', '/controlling/allocation-rules'],
  ['POST', '/controlling/allocation-rules', '/controlling/allocation-rules'],
  ['PUT', '/controlling/allocation-rules/{id}', '/controlling/allocation-rules/p1'],
  ['DELETE', '/controlling/allocation-rules/{id}', '/controlling/allocation-rules/p1'],
  ['GET', '/analytics/financial-kpis', '/analytics/financial-kpis'],
  ['POST', '/analytics/financial-kpis/snapshots', '/analytics/financial-kpis/snapshots'],
]);
