class BookingPayments1797292800023 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE payments ADD COLUMN booking_code text,
        ADD COLUMN customer_name text,
        ADD COLUMN customer_phone text,
        ADD COLUMN customer_email text,
        ADD COLUMN created_by text,
        ADD COLUMN payment_type text;
      CREATE INDEX payments_booking ON payments (reference_id, status) WHERE booking_code IS NOT NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE payments DROP COLUMN booking_code,
        DROP COLUMN customer_name,
        DROP COLUMN customer_phone,
        DROP COLUMN customer_email,
        DROP COLUMN created_by,
        DROP COLUMN payment_type;
    `);
  }
}

module.exports = { BookingPayments1797292800023 };
