import { PayablesLedgerResourceService } from './payables-ledger-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('PayablesLedgerResourceService', PayablesLedgerResourceService, [
  ['GET', '/accounts-payable/open-items', '/accounts-payable/open-items'],
  ['GET', '/accounts-payable/open-items/{id}', '/accounts-payable/open-items/p1'],
  ['POST', '/accounts-payable/open-items', '/accounts-payable/open-items'],
  ['GET', '/accounts-payable/open-items/{id}/history', '/accounts-payable/open-items/p1/history'],
  [
    'PUT',
    '/accounts-payable/open-items/{id}/skonto-terms',
    '/accounts-payable/open-items/p1/skonto-terms',
  ],
  ['POST', '/accounts-payable/open-items/{id}/block', '/accounts-payable/open-items/p1/block'],
  ['POST', '/accounts-payable/open-items/{id}/dispute', '/accounts-payable/open-items/p1/dispute'],
  ['POST', '/accounts-payable/open-items/{id}/release', '/accounts-payable/open-items/p1/release'],
  ['GET', '/accounts-payable/payment-runs', '/accounts-payable/payment-runs'],
  ['GET', '/accounts-payable/payment-runs/{id}', '/accounts-payable/payment-runs/p1'],
  ['POST', '/accounts-payable/payment-runs', '/accounts-payable/payment-runs'],
  [
    'POST',
    '/accounts-payable/payment-runs/{id}/submit',
    '/accounts-payable/payment-runs/p1/submit',
  ],
  [
    'POST',
    '/accounts-payable/payment-runs/{id}/recall',
    '/accounts-payable/payment-runs/p1/recall',
  ],
  [
    'DELETE',
    '/accounts-payable/payment-runs/{id}/items/{itemId}',
    '/accounts-payable/payment-runs/p1/items/p2',
  ],
  [
    'POST',
    '/accounts-payable/payment-runs/{id}/cancel',
    '/accounts-payable/payment-runs/p1/cancel',
  ],
  ['POST', '/accounts-payable/payment-runs/preview', '/accounts-payable/payment-runs/preview'],
  [
    'POST',
    '/accounts-payable/payment-runs/{id}/approve',
    '/accounts-payable/payment-runs/p1/approve',
  ],
  [
    'POST',
    '/accounts-payable/payment-runs/{id}/reject',
    '/accounts-payable/payment-runs/p1/reject',
  ],
  [
    'POST',
    '/accounts-payable/payment-runs/{id}/execute',
    '/accounts-payable/payment-runs/p1/execute',
  ],
  ['GET', '/accounts-payable/aging', '/accounts-payable/aging'],
  ['GET', '/accounts-payable/supplier-terms', '/accounts-payable/supplier-terms'],
  ['POST', '/accounts-payable/supplier-terms', '/accounts-payable/supplier-terms'],
  ['PUT', '/accounts-payable/supplier-terms/{id}', '/accounts-payable/supplier-terms/p1'],
  ['DELETE', '/accounts-payable/supplier-terms/{id}', '/accounts-payable/supplier-terms/p1'],
  ['POST', '/accounts-payable/supplier-terms/parse', '/accounts-payable/supplier-terms/parse'],
]);
