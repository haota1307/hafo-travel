class RefundAttachments1797292800054 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE payment_refund_attachments (
        media_id uuid PRIMARY KEY,
        refund_id uuid NOT NULL REFERENCES payment_refunds(id),
        position smallint NOT NULL CHECK (position BETWEEN 1 AND 5),
        name text NOT NULL,
        mime_type text NOT NULL,
        bytes integer NOT NULL CHECK (bytes BETWEEN 1 AND 10485760),
        uploaded_by text NOT NULL,
        uploaded_at timestamptz NOT NULL,
        UNIQUE (refund_id, position)
      )
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE payment_refund_attachments');
  }
}

module.exports = { RefundAttachments1797292800054 };
