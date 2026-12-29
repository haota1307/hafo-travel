class CancellationNotifications1796256000069 {
  name = 'CancellationNotifications1796256000069';

  async up(runner) {
    await runner.query(`
CREATE FUNCTION enqueue_cancellation_case_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  action text;
  notice_type text;
  code text;
  changed_at timestamptz;
  actor text;
BEGIN
  changed_at:=clock_timestamp();
  IF NEW.progress='resolved' AND OLD.progress<>'resolved' THEN
    action:='COMPLETE';
    notice_type:='CANCELLATION_CASE_COMPLETED';
    IF OLD.refund_confirmed_at IS DISTINCT FROM NEW.refund_confirmed_at THEN changed_at:=coalesce(NEW.refund_confirmed_at,changed_at); END IF;
  ELSIF NEW.progress='resolved' THEN RETURN NEW;
  ELSIF OLD.progress='resolved' OR NEW.operator_id IS DISTINCT FROM OLD.operator_id THEN
    action:='ASSIGN';
  ELSIF NEW.request_id IS DISTINCT FROM OLD.request_id AND NEW.request_id IS NOT NULL THEN
    action:='REMIND';
    notice_type:=CASE WHEN NEW.progress='change_requested' THEN 'CANCELLATION_CHANGE_REQUESTED' ELSE 'CANCELLATION_REFUND_REQUESTED' END;
    SELECT created_at INTO changed_at FROM booking_customer_requests WHERE id=NEW.request_id;
  ELSIF NEW.request_id IS NULL AND OLD.request_id IS NOT NULL THEN
    action:='RESCHEDULE';
    notice_type:='CANCELLATION_RESPONSE_CLOSED';
    SELECT resolved_at INTO changed_at FROM booking_customer_requests WHERE id=OLD.request_id;
  ELSE RETURN NEW;
  END IF;

  IF action='ASSIGN' THEN
    notice_type:=CASE WHEN NEW.operator_id IS NULL THEN 'CANCELLATION_CASE_OPENED' ELSE 'CANCELLATION_CASE_ASSIGNED' END;
  END IF;

  IF OLD.history IS DISTINCT FROM NEW.history THEN
    actor:=NEW.history->-1->>'actorUserId';
    changed_at:=coalesce((NEW.history->-1->>'at')::timestamptz,changed_at);
  END IF;
  SELECT 'DT-'||lpad(code_number::text,greatest(3,length(code_number::text)),'0') INTO code FROM bookings WHERE id=NEW.booking_id;
  INSERT INTO notification_outbox (id,payload,process_id)
  VALUES(gen_random_uuid(),jsonb_strip_nulls(jsonb_build_object(
   'type',notice_type,'priority','ATTENTION','occurredAt',changed_at,'occurrenceId',gen_random_uuid(),
   'actorUserId',actor,'assigneeUserId',NEW.operator_id,
   'target',jsonb_build_object('kind','CANCELLATION_CASE','id',NEW.departure_id),
   'data',jsonb_build_object('bookingCode',code,'bookingId',NEW.booking_id),
   'work',jsonb_build_object('key','case:'||NEW.departure_id||':'||NEW.booking_id,'version',nextval('notification_work_version'),'action',action)
  )),coalesce(nullif(current_setting('app.notification_process_id',true),''),gen_random_uuid()::text));
  RETURN NEW;
END $$;
CREATE TRIGGER cancellation_case_notify AFTER UPDATE OF progress,request_id,operator_id ON departure_cancellation_bookings
FOR EACH ROW EXECUTE FUNCTION enqueue_cancellation_case_change();
`);
  }

  async down(runner) {
    await runner.query(`DROP TRIGGER cancellation_case_notify ON departure_cancellation_bookings;
DROP FUNCTION enqueue_cancellation_case_change();`);
  }
}

module.exports = { CancellationNotifications1796256000069 };
