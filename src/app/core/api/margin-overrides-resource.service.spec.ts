import { MarginOverridesResourceService } from './margin-overrides-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('MarginOverridesResourceService', MarginOverridesResourceService, [
  ['GET', '/pricing/margin-overrides', '/pricing/margin-overrides'],
]);
