class CreateAuditOutbox1796256000008 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE audit_outbox (
        event_id uuid PRIMARY KEY,
        event jsonb NOT NULL,
        attempts integer NOT NULL DEFAULT 0,
        retry_at timestamptz NOT NULL DEFAULT statement_timestamp(),
        lease_token uuid,
        lease_expires_at timestamptz,
        failed_at timestamptz,
        failure_code text
      )
    `);
    await queryRunner.query(
      'CREATE INDEX audit_outbox_due_idx ON audit_outbox (retry_at,event_id) WHERE failed_at IS NULL',
    );
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE audit_outbox');
  }
}

module.exports = { CreateAuditOutbox1796256000008 };
