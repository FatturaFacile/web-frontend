import { HttpErrorResponse } from '@angular/common/http';
import {
  OmnichannelChannelFamily,
  OmnichannelChannelType,
  OmnichannelDeliveryStatus,
  OmnichannelEntityType,
  OmnichannelMessage,
} from './models/omnichannel.models';

export const OMNICHANNEL_MODULE = 'omnichannel';

export function channelFamily(type: OmnichannelChannelType): OmnichannelChannelFamily {
  if (type === 'whatsapp_cloud_api_meta') {
    return 'whatsapp';
  }
  return type === 'telegram_bot' ? 'telegram' : 'sms';
}

/** Font Awesome class of the channel logo. */
export function channelIcon(type: OmnichannelChannelType): string {
  switch (channelFamily(type)) {
    case 'whatsapp':
      return 'fa-brands fa-whatsapp';
    case 'telegram':
      return 'fa-brands fa-telegram';
    default:
      return 'fa-solid fa-comment-sms';
  }
}

export type TickKind = 'none' | 'single' | 'double' | 'double-read' | 'failed' | 'pending';

/** WhatsApp style indicator of an outbound message: one grey tick sent, two grey delivered, two blue read, red alert failed. */
export function tickKind(status: OmnichannelDeliveryStatus): TickKind {
  switch (status) {
    case 'queued':
      return 'pending';
    case 'sent':
      return 'single';
    case 'delivered':
      return 'double';
    case 'read':
    case 'replied':
      return 'double-read';
    case 'failed':
      return 'failed';
    default:
      return 'none';
  }
}

/** Colour of the delivery status tag. */
export function statusColor(status: OmnichannelDeliveryStatus): string {
  switch (status) {
    case 'read':
    case 'replied':
      return 'blue';
    case 'delivered':
      return 'green';
    case 'sent':
      return 'default';
    case 'failed':
      return 'red';
    case 'fallback_triggered':
      return 'orange';
    default:
      return 'gold';
  }
}

export interface DeliveryUpdate {
  delivery_status: OmnichannelDeliveryStatus;
  delivered_at: string | null;
  read_at: string | null;
  failure_reason: string | null;
}

/** Merges the status fields of a realtime delivery update into a message. */
export function applyDeliveryUpdate(message: OmnichannelMessage, update: DeliveryUpdate): OmnichannelMessage {
  return {
    ...message,
    delivery_status: update.delivery_status,
    delivered_at: update.delivered_at ?? message.delivered_at,
    read_at: update.read_at ?? message.read_at,
    failure_reason: update.failure_reason ?? message.failure_reason,
  };
}

const PLACEHOLDER = /\{\{\s*(\d+)\s*\}\}/g;

/** Replaces `{{n}}` placeholders of a template body with the given variables (unknown ones stay visible). */
export function renderBody(body: string, variables: Record<string, string>): string {
  return body.replace(PLACEHOLDER, (match: string, index: string) => {
    const value = variables[index];
    return value !== undefined && value !== '' ? value : match;
  });
}

/** Distinct placeholder indexes of a body, in ascending order. */
export function placeholderIndexes(body: string): number[] {
  const found = new Set<number>();
  for (const match of body.matchAll(PLACEHOLDER)) {
    found.add(Number(match[1]));
  }
  return [...found].sort((a, b) => a - b);
}

/** List page of the ERP records a thread can link to, or null when there is no page to jump to. */
export function entityRoute(type: OmnichannelEntityType | null, id: string | null): string[] | null {
  if (type === null || id === null) {
    return null;
  }
  switch (type) {
    case 'invoice':
      return ['/sales/invoices'];
    case 'quote':
      return ['/sales/quotes'];
    case 'appointment':
      return ['/appointments'];
    case 'sales_order':
      return ['/sales/orders'];
    case 'contact':
      return ['/crm/clients'];
    default:
      return null;
  }
}

export function apiErrorText(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { message?: unknown } | null;
    if (body !== null && typeof body?.message === 'string' && body.message !== '') {
      return body.message;
    }
  }
  return fallback;
}
