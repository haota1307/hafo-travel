class BookingReceipts1796256000015 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE booking_receipts (
        collection_id uuid PRIMARY KEY REFERENCES booking_collections(id),
        payment_id uuid NOT NULL UNIQUE,
        transaction_id uuid NOT NULL UNIQUE,
        status_version integer NOT NULL CHECK (status_version > 0)
      )
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE booking_receipts');
  }
}

module.exports = { BookingReceipts1796256000015 };
