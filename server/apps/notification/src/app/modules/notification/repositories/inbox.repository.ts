import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import type {
  ListNotificationsRequest,
  ListNotificationsResponse,
  NotificationCount,
  NotificationPreferences,
  SaveNotificationPreferencesRequest,
  UpdateNotificationHistoryRequest,
} from '@common/interfaces/grpc/notification/v1/notification';
import type { CreateInAppNotificationDto } from '@common/interfaces/kafka/in-app-notification.dto';
import {
  acceptWorkVersion,
  updateEarlierWork,
} from '@notification/repositories/notification-work';
import { InboxDatabase } from '@notification/repositories/inbox-database';

const preferenceColumns =
  'toast,sound,new_inquiries AS "newInquiries",new_bookings AS "newBookings",reminders';

@Injectable()
export class InboxRepository {
  constructor(private readonly database: InboxDatabase) {}

  async preferences(userId: string): Promise<NotificationPreferences> {
    const connection = await this.database.connect();
    const [row] = await connection.query<NotificationPreferences[]>(
      `SELECT ${preferenceColumns} FROM notification_preferences WHERE user_id=$1`,
      [userId],
    );

    return (
      row ?? {
        toast: true,
        sound: false,
        newInquiries: true,
        newBookings: true,
        reminders: true,
      }
    );
  }

  async savePreferences({
    userId,
    preferences,
  }: SaveNotificationPreferencesRequest): Promise<NotificationPreferences> {
    if (!preferences) {
      throw new BadRequestException('Missing notification preferences');
    }

    const connection = await this.database.connect();
    const { toast, sound, newInquiries, newBookings, reminders } = preferences;
    const [row] = await connection.query<NotificationPreferences[]>(
      `INSERT INTO notification_preferences(user_id,toast,sound,new_inquiries,new_bookings,reminders)
      VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (user_id)
      DO UPDATE SET toast=$2,sound=$3,new_inquiries=$4,new_bookings=$5,reminders=$6
      RETURNING ${preferenceColumns}`,
      [userId, toast, sound, newInquiries, newBookings, reminders],
    );

    return row;
  }

  async create(
    messageId: string,
    source: string,
    command: CreateInAppNotificationDto,
    recipients: string[],
  ) {
    const connection = await this.database.connect();
    const { occurrenceId, type, priority, occurredAt, target, data, work } =
      command;

    return connection.transaction(async (manager) => {
      if (!(await acceptWorkVersion(manager, source, command))) {
        return;
      }

      const [created] = await manager.query<{ id: string }[]>(
        `INSERT INTO notifications(message_id,source,occurrence_id,type,priority,occurred_at,target,data,work_key,work_version,work_action)
         SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11 FROM notification_rollout WHERE enabled_at <= $6::timestamptz FOR SHARE
         ON CONFLICT DO NOTHING RETURNING id`,
        [
          messageId,
          source,
          occurrenceId,
          type,
          priority,
          occurredAt,
          target,
          data,
          work?.key,
          work?.version,
          work?.action,
        ],
      );

      if (!created) {
        return;
      }

      const affected = await updateEarlierWork(manager, source, command);

      const added = await manager.query<{ userId: string }[]>(
        `INSERT INTO notification_recipients(notification_id,user_id)
         SELECT $1,recipient FROM unnest($2::text[]) AS recipient
         LEFT JOIN notification_preferences p ON p.user_id=recipient
         WHERE recipient=$3 OR CASE
           WHEN $4='INQUIRY_CREATED' THEN p.new_inquiries IS NOT FALSE
           WHEN $4='BOOKING_CREATED' THEN p.new_bookings IS NOT FALSE
           WHEN $4 IN ('CANCELLATION_CHANGE_REQUESTED','CANCELLATION_REFUND_REQUESTED') THEN true
           WHEN $5='REMIND' OR $4='DEPARTURE_REMINDER' THEN p.reminders IS NOT FALSE
           ELSE true
         END RETURNING user_id AS "userId"`,
        [created.id, recipients, command.assigneeUserId, type, work?.action],
      );

      return {
        createdId: created.id,
        affected,
        recipients: added.map((row) => row.userId),
      };
    });
  }

  async removeExpired(cutoff: Date) {
    const connection = await this.database.connect();

    await connection.transaction(async (manager) => {
      await manager.query(
        `UPDATE notification_rollout
         SET enabled_at = GREATEST(enabled_at, $1)`,
        [cutoff],
      );
      await manager.query('DELETE FROM notifications WHERE occurred_at < $1', [
        cutoff,
      ]);
    });
  }

  async hasStaffItems(userId: string, staffTargetKinds: string[]) {
    const connection = await this.database.connect();
    const [staffItem] = await connection.query<{ id: string }[]>(
      `SELECT n.id FROM notification_recipients r JOIN notifications n ON n.id=r.notification_id
       WHERE r.user_id=$1 AND r.deleted_at IS NULL AND n.target->>'kind'=ANY($2::text[]) LIMIT 1`,
      [userId, staffTargetKinds],
    );

    return !!staffItem;
  }

  async list(
    {
      userId,
      page = 1,
      limit = 10,
      status,
      type,
      from,
      to,
    }: ListNotificationsRequest,
    hidden: string[],
  ): Promise<ListNotificationsResponse> {
    const connection = await this.database.connect();

    const [result] = await connection.query<ListNotificationsResponse[]>(
      `WITH inbox AS (
        SELECT n.id,n.type,n.priority,n.occurred_at AS "occurredAt",n.target,n.data,r.read_at AS "readAt"
        FROM notification_recipients r JOIN notifications n ON n.id=r.notification_id
        WHERE r.user_id=$1 AND r.deleted_at IS NULL AND n.target->>'kind'<>ALL($2::text[])
      ), filtered AS (
        SELECT * FROM inbox
        WHERE ($3::text IS NULL OR ("readAt" IS NULL) = ($3='unread'))
          AND ($4::text IS NULL OR type=$4)
          AND ($5::date IS NULL OR "occurredAt" >= $5::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
          AND ($6::date IS NULL OR "occurredAt" < ($6::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
      )
      SELECT count(*)::int AS total,
        (SELECT count(*)::int FROM inbox WHERE "readAt" IS NULL) AS "unreadCount",
        COALESCE((SELECT jsonb_agg(items ORDER BY "occurredAt" DESC,id DESC) FROM
          (SELECT * FROM filtered ORDER BY "occurredAt" DESC,id DESC LIMIT $7 OFFSET $8) items),'[]') AS items
      FROM filtered`,
      [userId, hidden, status, type, from, to, limit, (page - 1) * limit],
    );

    return {
      ...result,
      items: result.items.map((item) => ({
        ...item,
        target:
          item.type === 'SAGA_INTERVENTION_REQUIRED' && item.target
            ? { kind: 'SAGA', id: item.target.id }
            : item.target,
        occurredAt: new Date(item.occurredAt).toISOString(),
        readAt: item.readAt ? new Date(item.readAt).toISOString() : undefined,
      })),
    };
  }

  async updateHistory(
    { userId, id, action }: UpdateNotificationHistoryRequest,
    hidden: string[],
  ): Promise<NotificationCount> {
    const connection = await this.database.connect();

    return connection.transaction(async (manager) => {
      const [, updated] = await manager.query<[unknown[], number]>(
        `UPDATE notification_recipients SET
           read_at=CASE WHEN $3='UNREAD' AND NOT (n.data ? 'workStatus') THEN NULL
                        WHEN $3 IN ('READ','READ_ALL') THEN COALESCE(read_at,now())
                        ELSE read_at END,
           deleted_at=CASE WHEN $3 IN ('DELETE_ONE','DELETE_READ') THEN now() END
         FROM notifications n
         WHERE user_id=$1 AND deleted_at IS NULL
           AND (($3 IN ('READ','UNREAD','DELETE_ONE') AND notification_id=$2)
                OR ($3='READ_ALL' AND read_at IS NULL)
                OR ($3='DELETE_READ' AND read_at IS NOT NULL))
           AND n.id=notification_id AND n.target->>'kind'<>ALL($4::text[])`,
        [userId, id, action, hidden],
      );

      if (!updated && action !== 'READ_ALL' && action !== 'DELETE_READ') {
        throw new NotFoundException('NOTIFICATION_NOT_FOUND');
      }

      const [counts] = await manager.query<NotificationCount[]>(
        `SELECT count(*)::int AS "unreadCount" FROM notification_recipients
         JOIN notifications n ON n.id=notification_id
         WHERE user_id=$1 AND deleted_at IS NULL AND read_at IS NULL
           AND n.target->>'kind'<>ALL($2::text[])`,
        [userId, hidden],
      );

      return counts;
    });
  }
}
