import { SelfInvoiceRulesResourceService } from './self-invoice-rules-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('SelfInvoiceRulesResourceService', SelfInvoiceRulesResourceService, [
  ['GET', '/esterometro/rules', '/esterometro/rules'],
  ['POST', '/esterometro/rules', '/esterometro/rules'],
  ['PUT', '/esterometro/rules/{id}', '/esterometro/rules/p1'],
  ['DELETE', '/esterometro/rules/{id}', '/esterometro/rules/p1'],
]);
