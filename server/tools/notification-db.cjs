const { migratePostgres } = require('./postgres-db.cjs');

const {
  Notifications1798416000000,
} = require('../apps/notification/migrations/1798416000000-notifications.cjs');

const {
  NotificationWork1798416000007,
} = require('../apps/notification/migrations/1798416000007-notification-work.cjs');

const {
  NotificationPreferences1798416000008,
} = require('../apps/notification/migrations/1798416000008-notification-preferences.cjs');

const {
  EmailDelivery1798800000001,
} = require('../apps/notification/migrations/1798800000001-email-delivery.cjs');
migratePostgres('Notification', [
  Notifications1798416000000,
  NotificationWork1798416000007,
  NotificationPreferences1798416000008,
  EmailDelivery1798800000001,
]);
