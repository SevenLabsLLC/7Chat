import type { NotificationView } from "@7chat/types";

/**
 * In-app delivery is the only channel that runs.
 * Email, browser push, and quiet hours are not implemented.
 * PushSubscription rows are never written. NotificationPreference stores quiet hours and nothing reads them when creating a notification.
 */
export interface NotificationDelivery {
  fanout(userId: string, notification: NotificationView): void;
}
