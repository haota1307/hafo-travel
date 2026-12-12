class CreateIdempotency1796256000006 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE create_idempotency (
        operation varchar(100) NOT NULL,
        actor_id varchar(128) NOT NULL,
        key uuid NOT NULL,
        fingerprint varchar(64) NOT NULL,
        response jsonb NOT NULL,
        expires_at timestamptz NOT NULL,
        PRIMARY KEY (operation, actor_id, key)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX create_idempotency_expiration_idx ON create_idempotency (expires_at)',
    );
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE create_idempotency');
  }
}

module.exports = { CreateIdempotency1796256000006 };
