class TaskNotifications1796256000068 {
  name = 'TaskNotifications1796256000068';

  async up(runner) {
    await runner.query(`
ALTER TABLE departure_tasks ADD COLUMN reminded_stage smallint NOT NULL DEFAULT 0;
CREATE INDEX departure_task_notifications_due ON departure_tasks(due_date) WHERE status<>'completed' AND reminded_stage<3;

CREATE FUNCTION enqueue_departure_task_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  action text;
  current_operator text;
  code text;
  item jsonb;
BEGIN
  IF NEW.status='completed' THEN
    IF OLD.status='completed' THEN RETURN NEW; END IF;
    action:='COMPLETE';
  ELSIF TG_OP='INSERT' OR OLD.status='completed' OR OLD.operator_id IS DISTINCT FROM NEW.operator_id THEN
    action:='ASSIGN';
    current_operator:=NEW.operator_id;
  ELSIF OLD.due_date IS DISTINCT FROM NEW.due_date THEN
    action:='RESCHEDULE';
  ELSE
    RETURN NEW;
  END IF;

  IF TG_OP='INSERT' OR OLD.status='completed' OR OLD.due_date IS DISTINCT FROM NEW.due_date THEN
    NEW.reminded_stage:=0;
  END IF;

  SELECT 'KH-' || lpad(code_number::text,greatest(3,length(code_number::text)),'0') INTO code FROM departures WHERE id=NEW.departure_id;
  item:=NEW.history->-1;
  INSERT INTO notification_outbox (id,payload,process_id)
  VALUES(gen_random_uuid(),jsonb_strip_nulls(jsonb_build_object(
    'type',CASE action WHEN 'ASSIGN' THEN 'DEPARTURE_TASK_ASSIGNED' WHEN 'COMPLETE' THEN 'DEPARTURE_TASK_COMPLETED' ELSE 'DEPARTURE_TASK_RESCHEDULED' END,
    'priority','NORMAL','occurredAt',item->>'occurredAt','occurrenceId',gen_random_uuid(),
    'actorUserId',nullif(item->>'actorUserId','system'),'assigneeUserId',current_operator,
    'target',jsonb_build_object('kind','DEPARTURE_TASK','id',NEW.departure_id),
    'data',jsonb_build_object('departureCode',code,'taskId',NEW.id,'taskKind',NEW.kind,'dueDate',NEW.due_date),
    'work',jsonb_build_object('key','task:'||NEW.id,'version',nextval('notification_work_version'),'action',action)
  )),coalesce(nullif(current_setting('app.notification_process_id',true),''),gen_random_uuid()::text));
  RETURN NEW;
END $$;
CREATE TRIGGER departure_task_notify BEFORE INSERT OR UPDATE OF status,operator_id,due_date ON departure_tasks
FOR EACH ROW EXECUTE FUNCTION enqueue_departure_task_change();
`);
  }

  async down(runner) {
    await runner.query(`DROP TRIGGER departure_task_notify ON departure_tasks;
DROP FUNCTION enqueue_departure_task_change();
DROP INDEX departure_task_notifications_due;
ALTER TABLE departure_tasks DROP COLUMN reminded_stage;`);
  }
}

module.exports = { TaskNotifications1796256000068 };
