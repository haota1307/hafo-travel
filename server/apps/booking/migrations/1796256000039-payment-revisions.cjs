class PaymentRevisions1796256000039 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE booking_payment_revisions (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        booking_id uuid NOT NULL REFERENCES bookings(id),
        request jsonb NOT NULL,
        process_id text NOT NULL
      );
      CREATE INDEX booking_payment_revisions_booking ON booking_payment_revisions (booking_id, id);
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE booking_payment_revisions');
  }
}

module.exports = { PaymentRevisions1796256000039 };
