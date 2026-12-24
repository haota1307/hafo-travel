class InternalCosts1796256000061 {
  name = 'InternalCosts1796256000061';

  async up(runner) {
    await runner.query(`ALTER TABLE booking_receipts ADD COLUMN cash_holder_id text;
ALTER TABLE departure_tasks ADD COLUMN party text, ADD COLUMN holder_id text;
CREATE UNIQUE INDEX departure_cash_task ON departure_tasks(transaction_id) WHERE kind='remittance';`);
  }

  async down(runner) {
    await runner.query(`DROP INDEX departure_cash_task;
ALTER TABLE departure_tasks DROP COLUMN party, DROP COLUMN holder_id;
ALTER TABLE booking_receipts DROP COLUMN cash_holder_id;`);
  }
}

module.exports = { InternalCosts1796256000061 };
