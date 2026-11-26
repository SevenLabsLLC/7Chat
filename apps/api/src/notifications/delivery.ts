import type { NotificationView } from "@7chat/types";

/**
 * In-app rows are the only server delivery.
 * The web client may show a local Notification for a mention or direct message while a tab is hidden.
 * That alert is created in the page. Email, web push, and quiet hours are not implemented.
 * PushSubscription rows are never written. NotificationPreference stores quiet hours and nothing reads them when creating a notification.
 */
export interface NotificationDelivery {
  fanout(userId: string, notification: NotificationView): void;
}
