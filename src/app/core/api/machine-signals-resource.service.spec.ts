import { MachineSignalsResourceService } from './machine-signals-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('MachineSignalsResourceService', MachineSignalsResourceService, [
  ['GET', '/manufacturing/machine-signal-maps', '/manufacturing/machine-signal-maps'],
  ['POST', '/manufacturing/machine-signal-maps', '/manufacturing/machine-signal-maps'],
  ['PUT', '/manufacturing/machine-signal-maps/{id}', '/manufacturing/machine-signal-maps/p1'],
  ['DELETE', '/manufacturing/machine-signal-maps/{id}', '/manufacturing/machine-signal-maps/p1'],
]);
