class CancellationCases1796256000055 {
  name = 'CancellationCases1796256000055';

  async up(queryRunner) {
    await queryRunner.query(`ALTER TABLE departure_cancellation_bookings
 ADD COLUMN operator_id text, ADD COLUMN operator_name text,
 ADD COLUMN history jsonb NOT NULL DEFAULT '[]',
 ADD COLUMN progress text CHECK(progress IN ('awaiting_contact','awaiting_response','change_requested','refund_requested','awaiting_refund','resolved'));
 UPDATE departure_cancellation_bookings c SET operator_id=d.operator_id,operator_name=d.operator_name,
 progress=CASE WHEN outcome='hold_cancelled' THEN 'resolved'
 WHEN outcome='cancellation_approved' THEN CASE WHEN retained_vnd>0 THEN 'awaiting_refund' ELSE 'resolved' END
 WHEN outcome='change_requested' THEN 'change_requested' ELSE 'awaiting_contact' END
 FROM departures d WHERE c.departure_id=d.id;
 ALTER TABLE departure_cancellation_bookings ALTER COLUMN progress SET NOT NULL;`);
  }

  async down(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE departure_cancellation_bookings DROP COLUMN operator_id, DROP COLUMN operator_name, DROP COLUMN progress, DROP COLUMN history',
    );
  }
}

module.exports = { CancellationCases1796256000055 };
