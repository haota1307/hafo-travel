import type { EntityManager } from 'typeorm';

import type { CreateInAppNotificationDto } from '@common/interfaces/kafka/in-app-notification.dto';

export function deliversWork({ work }: CreateInAppNotificationDto) {
  return !work || ['OPEN', 'ASSIGN', 'REMIND'].includes(work.action);
}

export async function acceptWorkVersion(
  manager: EntityManager,
  source: string,
  { work }: CreateInAppNotificationDto,
) {
  if (!work) {
    return true;
  }

  await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
    source + ':' + work.key,
  ]);

  const [newer] = await manager.query<{ id: string }[]>(
    `SELECT id FROM notifications
     WHERE source=$1 AND work_key=$2 AND work_version > $3
       AND (work_action IN ('ASSIGN','UNASSIGN','COMPLETE')
            OR ($4 = 'REMIND' AND work_action = 'RESCHEDULE'))
     LIMIT 1`,
    [source, work.key, work.version, work.action],
  );

  return !newer;
}

export async function updateEarlierWork(
  manager: EntityManager,
  source: string,
  { work, actorUserId, occurredAt }: CreateInAppNotificationDto,
) {
  if (!work || work.action === 'OPEN' || work.action === 'REMIND') {
    return [];
  }

  const change = {
    workStatus:
      work.action === 'COMPLETE' || work.action === 'RESCHEDULE'
        ? 'PROCESSED'
        : 'TRANSFERRED',
    workChangedBy: actorUserId,
    workChangedAt: occurredAt,
  };

  const [rows] = await manager.query<[{ userId: string }[], number]>(
    `WITH changed AS (
       UPDATE notifications SET data = data || $4::jsonb
       WHERE source=$1 AND work_key=$2 AND work_version < $3
         AND work_action IN ('OPEN','ASSIGN','REMIND') AND NOT (data ? 'workStatus')
         AND ($5 <> 'RESCHEDULE' OR work_action='REMIND')
       RETURNING id
     )
     UPDATE notification_recipients SET read_at = COALESCE(read_at, $6)
     WHERE notification_id IN (SELECT id FROM changed) AND deleted_at IS NULL
     RETURNING user_id AS "userId"`,
    [source, work.key, work.version, change, work.action, occurredAt],
  );

  return rows.map((row) => row.userId);
}
