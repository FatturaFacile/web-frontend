import { SelfInvoiceRulesResourceService } from './self-invoice-rules-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('SelfInvoiceRulesResourceService', SelfInvoiceRulesResourceService, [
  ['GET', '/esterometro/rules', '/esterometro/rules'],
  ['POST', '/esterometro/rules', '/esterometro/rules'],
  ['PUT', '/esterometro/rules/{id}', '/esterometro/rules/p1'],
  ['DELETE', '/esterometro/rules/{id}', '/esterometro/rules/p1'],
  ['GET', '/esterometro/self-invoices', '/esterometro/self-invoices'],
  ['GET', '/esterometro/self-invoices/{id}', '/esterometro/self-invoices/p1'],
  [
    'POST',
    '/esterometro/self-invoices/{id}/sdi-notification',
    '/esterometro/self-invoices/p1/sdi-notification',
  ],
]);
