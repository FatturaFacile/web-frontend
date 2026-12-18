import type { NotificationsChangedEvent } from '../models/platform.model';
import type { SalesBoardUpdatedEvent } from '../models/sales-pipeline.model';

/** `NotificationsChanged` hub payload (camelCase, group `user:{userId}`). */
export interface NotificationsChangedPayload {
  readonly unreadCount: number;
  readonly notification: {
    readonly id: string;
    readonly type: string;
    readonly data: { title?: string; message?: string; url?: string; [key: string]: unknown };
    readonly readAt: string | null;
    readonly createdAt: string;
  } | null;
}

/** `SalesPipelineChanged` hub payload (group `tenant:{tenantId}`). */
export interface SalesPipelineChangedPayload {
  readonly opportunityId: string;
  readonly change: SalesBoardUpdatedEvent['change'];
  readonly pipelineId: string | null;
  readonly stageId: string | null;
  readonly actorUserId: string | null;
}

/** Maps the camelCase hub payloads to the internal models the screens already use, in one place. */
export function toNotificationsChangedEvent(
  payload: NotificationsChangedPayload,
): NotificationsChangedEvent {
  const item = payload.notification;
  return {
    unread_count: payload.unreadCount,
    notification:
      item === null
        ? null
        : {
            id: item.id,
            type: item.type,
            data: item.data,
            read_at: item.readAt,
            created_at: item.createdAt,
          },
  };
}

export function toSalesBoardUpdatedEvent(
  payload: SalesPipelineChangedPayload,
): SalesBoardUpdatedEvent {
  return {
    opportunity_id: payload.opportunityId,
    change: payload.change,
    pipeline_id: payload.pipelineId,
    stage_id: payload.stageId,
    actor_user_id: payload.actorUserId,
  };
}
