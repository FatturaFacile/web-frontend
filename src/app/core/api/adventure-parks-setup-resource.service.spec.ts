import { AdventureParksSetupResourceService } from './adventure-parks-setup-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('AdventureParksSetupResourceService', AdventureParksSetupResourceService, [
  ['GET', '/adventure-parks/slots', '/adventure-parks/slots'],
  ['POST', '/adventure-parks/slots', '/adventure-parks/slots'],
  ['PUT', '/adventure-parks/slots/{id}', '/adventure-parks/slots/p1'],
  ['DELETE', '/adventure-parks/slots/{id}', '/adventure-parks/slots/p1'],
  ['GET', '/adventure-parks/workshops', '/adventure-parks/workshops'],
  ['POST', '/adventure-parks/workshops', '/adventure-parks/workshops'],
  ['PUT', '/adventure-parks/workshops/{id}', '/adventure-parks/workshops/p1'],
  ['DELETE', '/adventure-parks/workshops/{id}', '/adventure-parks/workshops/p1'],
  ['GET', '/adventure-parks/ppe', '/adventure-parks/ppe'],
  ['PUT', '/adventure-parks/ppe/{id}', '/adventure-parks/ppe/p1'],
  ['DELETE', '/adventure-parks/ppe/{id}', '/adventure-parks/ppe/p1'],
]);
