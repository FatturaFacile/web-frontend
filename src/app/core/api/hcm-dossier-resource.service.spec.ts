import { HcmDossierResourceService } from './hcm-dossier-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('HcmDossierResourceService', HcmDossierResourceService, [
  ['GET', '/hcm/employees', '/hcm/employees'],
  ['GET', '/hcm/employees/{id}', '/hcm/employees/p1'],
  ['POST', '/hcm/employees', '/hcm/employees'],
  ['PUT', '/hcm/employees/{id}', '/hcm/employees/p1'],
  ['GET', '/hcm/employees/{id}/history', '/hcm/employees/p1/history'],
  ['GET', '/hcm/employees/{id}/documents', '/hcm/employees/p1/documents'],
  ['GET', '/hcm/employees/{id}/permit-profile', '/hcm/employees/p1/permit-profile'],
  ['PUT', '/hcm/employees/{id}/permit-profile', '/hcm/employees/p1/permit-profile'],
  ['GET', '/hcm/employees/{id}/remote-work-summary', '/hcm/employees/p1/remote-work-summary'],
  ['POST', '/hcm/employees/{id}/remote-work-logs', '/hcm/employees/p1/remote-work-logs'],
  ['POST', '/hcm/employees/{id}/amendments', '/hcm/employees/p1/amendments'],
  ['DELETE', '/hcm/employees/{id}', '/hcm/employees/p1'],
  ['GET', '/hcm/documents/{id}/delivery-proof', '/hcm/documents/p1/delivery-proof'],
  ['GET', '/settings/users', '/settings/users'],
  ['GET', '/hr/time-bank/balance', '/hr/time-bank/balance'],
  ['PUT', '/hr/time-bank/settings/{id}', '/hr/time-bank/settings/p1'],
  ['POST', '/hr/time-bank/opening-balance', '/hr/time-bank/opening-balance'],
  ['POST', '/hr/time-bank/time-off', '/hr/time-bank/time-off'],
  ['GET', '/hcm/payslip-batches', '/hcm/payslip-batches'],
  ['GET', '/hcm/payslip-batches/{id}', '/hcm/payslip-batches/p1'],
  ['POST', '/hcm/payslip-batches/split-and-publish', '/hcm/payslip-batches/split-and-publish'],
  [
    'POST',
    '/hcm/payslip-batches/{id}/assign-unmatched',
    '/hcm/payslip-batches/p1/assign-unmatched',
  ],
  ['GET', '/hcm/change-requests', '/hcm/change-requests'],
  ['POST', '/hcm/change-requests/{id}/review', '/hcm/change-requests/p1/review'],
  ['GET', '/hcm/reference/border-municipalities', '/hcm/reference/border-municipalities'],
]);
