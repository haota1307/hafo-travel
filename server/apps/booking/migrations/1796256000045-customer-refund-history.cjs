class CustomerRefundHistory1796256000045 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE booking_refunds
        ADD COLUMN code text,
        ADD COLUMN method text CHECK (method IN ('cash', 'transfer')),
        ADD COLUMN occurred_at timestamptz;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE booking_refunds
        DROP COLUMN code,
        DROP COLUMN method,
        DROP COLUMN occurred_at;
    `);
  }
}

module.exports = { CustomerRefundHistory1796256000045 };
