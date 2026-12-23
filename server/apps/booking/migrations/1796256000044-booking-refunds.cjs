class BookingRefunds1796256000044 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE booking_refunds (
        refund_id uuid PRIMARY KEY,
        booking_id uuid NOT NULL REFERENCES bookings(id),
        amount bigint NOT NULL CHECK (amount > 0),
        voided boolean NOT NULL DEFAULT false
      );
      CREATE INDEX booking_refunds_active ON booking_refunds (booking_id) WHERE NOT voided;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE booking_refunds');
  }
}

module.exports = { BookingRefunds1796256000044 };
