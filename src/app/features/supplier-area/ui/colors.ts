import { ExpiryUrgency } from '../domain/qualification.model';

/** NG-ZORRO tag colours of the statuses of the supplier area. */

export function verificationColor(status: string): string {
  switch (status) {
    case 'APPROVED':
      return 'green';
    case 'PENDING_REVIEW':
      return 'blue';
    case 'REJECTED':
      return 'red';
    case 'EXPIRED':
      return 'volcano';
    case 'MISSING':
      return 'orange';
    default:
      return 'default';
  }
}

export function criticalityColor(criticality: string): string {
  return criticality === 'BLOCKING' ? 'red' : 'gold';
}

export function urgencyColor(urgency: ExpiryUrgency): string {
  switch (urgency) {
    case 'expired':
    case 'critical':
      return 'red';
    case 'soon':
      return 'orange';
    case 'ok':
      return 'green';
    default:
      return 'default';
  }
}

export function orderStatusColor(status: string): string {
  switch (status.toLowerCase()) {
    case 'sent':
      return 'blue';
    case 'confirmed':
    case 'received':
      return 'green';
    case 'partially_received':
      return 'cyan';
    case 'cancelled':
      return 'red';
    default:
      return 'default';
  }
}

export function proposalStatusColor(status: string): string {
  switch (status) {
    case 'PENDING':
      return 'blue';
    case 'APPROVED':
      return 'green';
    case 'REJECTED':
      return 'red';
    default:
      return 'default';
  }
}

export function asnStatusColor(status: string): string {
  switch (status) {
    case 'DRAFT':
      return 'default';
    case 'SUBMITTED':
      return 'blue';
    case 'RECEIVING':
      return 'cyan';
    case 'RECEIVED':
      return 'green';
    case 'CANCELLED':
      return 'red';
    default:
      return 'default';
  }
}

export function severityColor(severity: string): string {
  switch (severity) {
    case 'critical':
      return 'red';
    case 'high':
      return 'orange';
    case 'medium':
      return 'gold';
    default:
      return 'blue';
  }
}

export function userStatusColor(status: string): string {
  switch (status) {
    case 'ACTIVE':
      return 'green';
    case 'INVITED':
      return 'blue';
    default:
      return 'red';
  }
}
