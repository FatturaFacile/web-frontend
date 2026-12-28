import { PackingSessionsResourceService } from './packing-sessions-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('PackingSessionsResourceService', PackingSessionsResourceService, [
  ['GET', '/wms/packing/sessions', '/wms/packing/sessions'],
  ['GET', '/wms/packing/sessions/{id}', '/wms/packing/sessions/p1'],
]);
