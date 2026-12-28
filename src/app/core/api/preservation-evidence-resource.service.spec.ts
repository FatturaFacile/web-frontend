import { PreservationEvidenceResourceService } from './preservation-evidence-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway(
  'PreservationEvidenceResourceService',
  PreservationEvidenceResourceService,
  [
    ['GET', '/preservation/batches', '/preservation/batches'],
    [
      'GET',
      '/preservation/batches/{id}/gebuev-manifest',
      '/preservation/batches/p1/gebuev-manifest',
    ],
    ['GET', '/preservation/items', '/preservation/items'],
    ['GET', '/preservation/items/{id}/merkle-proof', '/preservation/items/p1/merkle-proof'],
    ['GET', '/preservation/gebuev/dossiers', '/preservation/gebuev/dossiers'],
    ['POST', '/preservation/gebuev/dossiers', '/preservation/gebuev/dossiers'],
    [
      'POST',
      '/preservation/gebuev/dossiers/{id}/approve',
      '/preservation/gebuev/dossiers/p1/approve',
    ],
  ],
);
