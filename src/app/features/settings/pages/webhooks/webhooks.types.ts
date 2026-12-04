import type { ExtraRecord } from '@core';

export type EndpointStatus = 'active' | 'disabled';
export type DeliveryStatus = 'pending' | 'retrying' | 'succeeded' | 'dead';

export interface WebhookEndpoint {
  id: string;
  name: string;
  url: string;
  description: string | null;
  status: EndpointStatus;
  events: string[];
  payload_version: string;
  secret_hint: string | null;
  /** Present only in the response that creates the endpoint or rotates its secret. */
  secret: string | null;
  consecutive_failures: number;
  disabled_reason: string | null;
  last_success_at: string | null;
  last_failure_at: string | null;
}

export interface WebhookEventDefinition {
  name: string;
  label: string;
  module: string;
  description: string;
  data_fields: Record<string, string> | string[];
}

export interface WebhookCatalog {
  events: WebhookEventDefinition[];
  signature: {
    header: string;
    format: string;
    plain_signature?: { header: string; format: string };
    other_headers?: Record<string, string>;
  };
}

export interface WebhookAttempt {
  attempt_number: number;
  succeeded: boolean;
  response_code: number | null;
  duration_ms: number | null;
  error: string | null;
  response_excerpt: string | null;
  created_at: string | null;
}

export interface WebhookDelivery {
  id: string;
  webhook_endpoint_id: string;
  event_name: string;
  status: DeliveryStatus;
  attempts: number;
  is_test: boolean;
  last_response_code: number | null;
  last_error: string | null;
  last_duration_ms: number | null;
  delivered_at: string | null;
  created_at: string | null;
}

/** A delivery with the JSON it sent and the log of its attempts (the detail endpoint). */
export interface WebhookDeliveryDetail extends WebhookDelivery {
  payload: Record<string, unknown>;
  attempt_log: WebhookAttempt[];
}

export interface EndpointForm {
  id: string | null;
  name: string;
  url: string;
  description: string;
  events: string[];
}

export interface IssuedSecret {
  endpointName: string;
  secret: string;
}

/** The loosely typed API records as the typed shapes of this page. */
export function asEndpoint(record: ExtraRecord): WebhookEndpoint {
  return record as unknown as WebhookEndpoint;
}

export function asDelivery(record: ExtraRecord): WebhookDelivery {
  return record as unknown as WebhookDelivery;
}

export function asDeliveryDetail(record: ExtraRecord): WebhookDeliveryDetail {
  return record as unknown as WebhookDeliveryDetail;
}

/** Events grouped by the module that raises them, in catalogue order. */
export function groupEventsByModule(events: WebhookEventDefinition[]): { module: string; events: WebhookEventDefinition[] }[] {
  const groups = new Map<string, WebhookEventDefinition[]>();
  for (const event of events) {
    groups.set(event.module, [...(groups.get(event.module) ?? []), event]);
  }
  return [...groups.entries()].map(([module, grouped]) => ({ module, events: grouped }));
}

/** The secret as the table shows it: masked, with the last characters that identify it. */
export function maskSecret(hint: string | null): string {
  return `whsec_••••••••${hint ?? ''}`;
}

export const DELIVERY_COLORS: Record<DeliveryStatus, string> = {
  pending: 'blue',
  retrying: 'orange',
  succeeded: 'green',
  dead: 'red',
};

/** A delivery can be sent again unless it is still in progress. */
export function canRedeliver(delivery: WebhookDelivery): boolean {
  return delivery.status === 'dead' || delivery.status === 'succeeded';
}

export function httpColor(code: number | null): string {
  if (code === null) {
    return 'default';
  }
  return code >= 200 && code < 300 ? 'green' : code >= 400 && code < 500 ? 'orange' : 'red';
}
