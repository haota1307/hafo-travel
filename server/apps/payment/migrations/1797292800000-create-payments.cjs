class CreatePayments1797292800000 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE payments (
        id uuid PRIMARY KEY,
        reference_id text NOT NULL,
        collection_id text NOT NULL,
        payment_code text NOT NULL,
        amount bigint NOT NULL CHECK (amount > 0 AND amount <= 9007199254740991),
        description text NOT NULL,
        status text NOT NULL CHECK (status IN ('PENDING', 'SUCCEEDED', 'EXPIRED', 'CANCELLED')),
        created_at timestamptz NOT NULL,
        expires_at timestamptz NOT NULL,
        bank_transfer jsonb NOT NULL,
        CONSTRAINT payments_code_key UNIQUE (payment_code)
      )
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE payments');
  }
}

module.exports = { CreatePayments1797292800000 };
