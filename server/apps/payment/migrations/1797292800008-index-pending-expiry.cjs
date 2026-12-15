class IndexPendingExpiry1797292800008 {
  async up(queryRunner) {
    await queryRunner.query(
      "CREATE INDEX payments_pending_expiry_idx ON payments (expires_at) WHERE status = 'PENDING'",
    );
  }

  async down(queryRunner) {
    await queryRunner.query('DROP INDEX payments_pending_expiry_idx');
  }
}

module.exports = { IndexPendingExpiry1797292800008 };
