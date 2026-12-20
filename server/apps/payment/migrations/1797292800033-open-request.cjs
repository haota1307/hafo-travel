class OpenRequest1797292800033 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE payments ADD COLUMN open_request boolean NOT NULL DEFAULT false;
      UPDATE payments SET open_request = true WHERE id IN (
        SELECT id FROM (
          SELECT DISTINCT ON (collection_id) id, status FROM payments
          WHERE booking_code IS NOT NULL AND method = 'transfer'
          ORDER BY collection_id, created_at DESC, id DESC
        ) latest WHERE status IN ('PENDING','EXPIRED')
      );
      CREATE UNIQUE INDEX payments_open_request ON payments (collection_id) WHERE open_request;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('ALTER TABLE payments DROP COLUMN open_request');
  }
}

module.exports = { OpenRequest1797292800033 };
