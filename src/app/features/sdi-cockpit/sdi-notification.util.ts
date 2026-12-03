import { FpaNotification } from '@core';

/** The SDI notification types, in the order of the monitor columns. */
export const SDI_NOTIFICATION_TYPES = ['NS', 'RC', 'MC', 'NE', 'DT', 'AT', 'MT'] as const;
export type SdiNotificationType = (typeof SDI_NOTIFICATION_TYPES)[number];

export const SDI_NOTIFICATION_COLORS: Readonly<Record<SdiNotificationType, string>> = {
  RC: 'green',
  NE: 'green',
  DT: 'green',
  AT: 'orange',
  MC: 'orange',
  NS: 'red',
  MT: 'blue',
};

/** For each notification type, the latest notification received for a transmission (null when none yet). */
export function notificationMatrix(
  notifications: readonly FpaNotification[],
): Record<SdiNotificationType, FpaNotification | null> {
  const matrix = Object.fromEntries(SDI_NOTIFICATION_TYPES.map((type) => [type, null])) as Record<
    SdiNotificationType,
    FpaNotification | null
  >;
  for (const notification of notifications) {
    const current = matrix[notification.type];
    if (current === null || (notification.received_at ?? '') >= (current.received_at ?? '')) {
      matrix[notification.type] = notification;
    }
  }
  return matrix;
}

/** True when the transmission has a notification that needs attention (NS discard or MC failed delivery). */
export function needsAttention(matrix: Record<SdiNotificationType, FpaNotification | null>): boolean {
  return matrix.NS !== null || matrix.MC !== null;
}
