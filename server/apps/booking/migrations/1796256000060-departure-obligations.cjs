class DepartureObligations1796256000060 {
  name = 'DepartureObligations1796256000060';

  async up(runner) {
    await runner.query(`
 ALTER TABLE booking_reconciliation ADD COLUMN amount_vnd bigint;
 ALTER TABLE departure_tasks ADD COLUMN transaction_id uuid;
 CREATE INDEX departure_tasks_by_booking ON departure_tasks(booking_id);
 CREATE UNIQUE INDEX departure_task_obligation ON departure_tasks(departure_id,booking_id,kind,transaction_id) NULLS NOT DISTINCT WHERE kind IN ('debt','refund','reconciliation');
 CREATE VIEW departure_obligations AS SELECT booking.departure_id,booking.code_number,booking.id AS "bookingId", 'DT-' || lpad(booking.code_number::text, greatest(3, length(booking.code_number::text)), '0') AS "bookingCode", obligation.kind, obligation.amount::float8 AS "amountVnd", obligation.transaction_id AS "transactionId", obligation.payment_id AS "paymentId"
FROM bookings booking
CROSS JOIN LATERAL (
    SELECT coalesce(sum(collection.amount), 0) AS paid
    FROM booking_collections collection JOIN booking_receipts receipt ON receipt.collection_id = collection.id
    WHERE collection.booking_id = booking.id AND NOT receipt.voided
  ) receipts
CROSS JOIN LATERAL (
    SELECT coalesce(sum(refund.amount), 0) AS refunded
    FROM booking_refunds refund WHERE refund.booking_id = booking.id AND NOT refund.voided
  ) refunds
  CROSS JOIN LATERAL (
    SELECT receipts.paid - refunds.refunded AS retained
  ) balance
CROSS JOIN LATERAL (
  SELECT CASE WHEN delta>0 THEN 'debt' ELSE 'refund' END AS kind, abs(delta) AS amount, null::uuid AS transaction_id, null::uuid AS payment_id
  FROM (SELECT (booking.data->>'totalVnd')::bigint-balance.retained AS delta) totals WHERE delta<>0
  UNION ALL
  SELECT 'reconciliation', coalesce(rec.amount_vnd,col.amount), rec.transaction_id, rec.payment_id
  FROM booking_collections col JOIN booking_reconciliation rec ON rec.collection_id=col.id
  WHERE col.booking_id=booking.id AND NOT rec.resolved AND (rec.confirmed_payment_id IS NULL OR rec.confirmed_payment_id=rec.payment_id)
  AND NOT EXISTS(SELECT 1 FROM booking_receipts br WHERE br.collection_id=col.id AND br.transaction_id=rec.transaction_id AND NOT br.voided)
) obligation
WHERE booking.status='confirmed'
;
 CREATE FUNCTION sync_departure_obligations() RETURNS trigger LANGUAGE plpgsql AS $$
 DECLARE target uuid;
 BEGIN
 IF TG_TABLE_NAME='bookings' THEN
   target:=NEW.id;
 ELSIF TG_TABLE_NAME='booking_refunds' THEN
   target:=NEW.booking_id;
 ELSE
   SELECT booking_id INTO target FROM booking_collections WHERE id=NEW.collection_id;
 END IF;
 IF TG_TABLE_NAME='booking_reconciliation' THEN
   PERFORM 1 FROM departures d JOIN bookings b ON b.departure_id=d.id WHERE b.id=target FOR UPDATE OF d;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM departure_tasks WHERE booking_id=target AND kind IN ('debt','refund','reconciliation')) THEN
   RETURN NEW;
 END IF;
 WITH changes AS (
 SELECT t.id, coalesce(o."amountVnd",0)::bigint amount,
 CASE WHEN o.kind IS NULL THEN 'completed' WHEN t.status='completed' THEN 'pending' ELSE t.status END state,
 CASE WHEN o.kind IS NULL THEN 'settled' END outcome
 FROM departure_tasks t LEFT JOIN departure_obligations o ON o."bookingId"=t.booking_id AND o.departure_id=t.departure_id AND o.kind=t.kind AND o."transactionId" IS NOT DISTINCT FROM t.transaction_id
 WHERE t.booking_id=target AND t.kind IN ('debt','refund','reconciliation')
 )
 UPDATE departure_tasks t SET amount_vnd=c.amount,status=c.state,result=c.outcome,revision=t.revision+1,
 history=t.history||jsonb_strip_nulls(jsonb_build_object(
 'actorUserId','system','occurredAt',to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
 'operatorName',t.operator_name,'operatorId',t.operator_id,'dueDate',t.due_date,'amountVnd',c.amount,'status',c.state,'result',c.outcome))
 FROM changes c WHERE t.id=c.id AND (t.amount_vnd IS DISTINCT FROM c.amount OR t.status<>c.state);
 RETURN NEW;
 END $$;
 CREATE TRIGGER sync_task_price AFTER UPDATE OF data ON bookings FOR EACH ROW WHEN (OLD.data->>'totalVnd' IS DISTINCT FROM NEW.data->>'totalVnd') EXECUTE FUNCTION sync_departure_obligations();
 CREATE TRIGGER sync_task_receipt AFTER INSERT OR UPDATE ON booking_receipts FOR EACH ROW EXECUTE FUNCTION sync_departure_obligations();
 CREATE TRIGGER sync_task_refund AFTER INSERT OR UPDATE ON booking_refunds FOR EACH ROW EXECUTE FUNCTION sync_departure_obligations();
 CREATE TRIGGER sync_task_review AFTER INSERT OR UPDATE ON booking_reconciliation FOR EACH ROW EXECUTE FUNCTION sync_departure_obligations();
 `);
  }

  async down(runner) {
    await runner.query(`
 DROP TRIGGER sync_task_review ON booking_reconciliation;
 DROP TRIGGER sync_task_refund ON booking_refunds;
 DROP TRIGGER sync_task_receipt ON booking_receipts;
 DROP TRIGGER sync_task_price ON bookings;
 DROP FUNCTION sync_departure_obligations();
 DROP INDEX departure_tasks_by_booking;
 DROP VIEW departure_obligations;
 ALTER TABLE booking_reconciliation DROP COLUMN amount_vnd;
 ALTER TABLE departure_tasks DROP COLUMN transaction_id;`);
  }
}

module.exports = { DepartureObligations1796256000060 };
