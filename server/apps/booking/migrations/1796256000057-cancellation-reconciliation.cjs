class CancellationReconciliation1796256000057 {
  name = 'CancellationReconciliation1796256000057';

  async up(runner) {
    await runner.query(`ALTER TABLE booking_collections ADD COLUMN cancelled_departure_id uuid;
    CREATE TABLE booking_reconciliation (
      transaction_id uuid PRIMARY KEY,
      collection_id uuid,
      payment_id uuid,
      confirmed_payment_id uuid,
      resolved boolean NOT NULL DEFAULT false
    );
    CREATE INDEX booking_reconciliation_collection ON booking_reconciliation(collection_id) WHERE NOT resolved;`);
  }

  async down(runner) {
    await runner.query(
      'DROP TABLE booking_reconciliation; ALTER TABLE booking_collections DROP COLUMN cancelled_departure_id',
    );
  }
}

module.exports = { CancellationReconciliation1796256000057 };
