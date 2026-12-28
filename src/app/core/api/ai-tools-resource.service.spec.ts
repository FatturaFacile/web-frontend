import { AiToolsResourceService } from './ai-tools-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('AiToolsResourceService', AiToolsResourceService, [
  ['GET', '/ai/suggestions', '/ai/suggestions'],
  ['GET', '/ai/suggestions/{id}', '/ai/suggestions/p1'],
  ['POST', '/ai/suggestions/extract', '/ai/suggestions/extract'],
  ['POST', '/ai/accounting/coding', '/ai/accounting/coding'],
  ['POST', '/ai/accounting/reconciliation', '/ai/accounting/reconciliation'],
  ['POST', '/ai/copilot/query', '/ai/copilot/query'],
  ['POST', '/ai/copilot/drafts', '/ai/copilot/drafts'],
  ['POST', '/ai/copilot/index/rebuild', '/ai/copilot/index/rebuild'],
]);
