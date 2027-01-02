class PaymentAdjustments1796256000086 {
  async up(runner) {
    await runner.query(`
      CREATE TABLE payment_adjustment_outbox (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id uuid NOT NULL REFERENCES bookings(id),
        sequence integer NOT NULL CHECK (sequence > 0),
        request jsonb NOT NULL,
        process_id text NOT NULL,
        status text NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'failed', 'requires_intervention', 'synced')),
        attempts integer NOT NULL DEFAULT 0,
        retry_actor text,
        retry_at timestamptz,
        command_key text UNIQUE,
        signal_token text,
        step_result jsonb,
        next_attempt_at timestamptz DEFAULT now(),
        lease_token uuid,
        UNIQUE (booking_id, sequence)
      );
      CREATE INDEX adjustment_due ON payment_adjustment_outbox(next_attempt_at)
        WHERE status <> 'synced';
      INSERT INTO payment_adjustment_outbox (booking_id, sequence, request, process_id)
      SELECT booking_id, row_number() OVER (PARTITION BY booking_id ORDER BY id),
        request, process_id
      FROM booking_payment_revisions;
      DROP TABLE booking_payment_revisions;
 `);
  }

  async down(runner) {
    const {
      PaymentRevisions1796256000039,
    } = require('./1796256000039-payment-revisions.cjs');
    await new PaymentRevisions1796256000039().up(runner);
    await runner.query(`INSERT INTO booking_payment_revisions(booking_id,request,process_id)
 SELECT booking_id,request,process_id FROM payment_adjustment_outbox WHERE status<>'synced' ORDER BY booking_id,sequence;
 DROP TABLE payment_adjustment_outbox;`);
  }
}
module.exports = { PaymentAdjustments1796256000086 };
