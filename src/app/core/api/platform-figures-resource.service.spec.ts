import { PlatformFiguresResourceService } from './platform-figures-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('PlatformFiguresResourceService', PlatformFiguresResourceService, [
  ['GET', '/platform/dashboard-kpis', '/platform/dashboard-kpis'],
]);
