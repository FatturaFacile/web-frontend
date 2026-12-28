import { TransferDiscrepanciesResourceService } from './transfer-discrepancies-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway(
  'TransferDiscrepanciesResourceService',
  TransferDiscrepanciesResourceService,
  [
    ['GET', '/inventory/transfer-discrepancies', '/inventory/transfer-discrepancies'],
    [
      'POST',
      '/inventory/transfer-discrepancies/{id}/resolve',
      '/inventory/transfer-discrepancies/p1/resolve',
    ],
    ['GET', '/inventory/in-transit', '/inventory/in-transit'],
  ],
);
