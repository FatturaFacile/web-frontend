import { SubscriptionsIndexationResourceService } from './subscriptions-indexation-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway(
  'SubscriptionsIndexationResourceService',
  SubscriptionsIndexationResourceService,
  [
    ['GET', '/subscriptions/indexation/indices', '/subscriptions/indexation/indices'],
    ['POST', '/subscriptions/indexation/indices', '/subscriptions/indexation/indices'],
    ['GET', '/subscriptions/indexation/adjustments', '/subscriptions/indexation/adjustments'],
    ['POST', '/subscriptions/indexation/process', '/subscriptions/indexation/process'],
    ['GET', '/sub/contracts', '/sub/contracts'],
    ['GET', '/sub/contracts/{id}', '/sub/contracts/p1'],
    ['PUT', '/sub/contracts/{id}/indexation', '/sub/contracts/p1/indexation'],
    ['GET', '/sub/contracts/{id}/indexation/preview', '/sub/contracts/p1/indexation/preview'],
    ['POST', '/sub/contracts/{id}/indexation/apply', '/sub/contracts/p1/indexation/apply'],
  ],
);
