class EmailDelivery1798800000001 {
  name = 'EmailDelivery1798800000001';
  async up(queryRunner) {
    await queryRunner.query(`CREATE TABLE email_delivery (
 kind text NOT NULL, request_id text NOT NULL, lease_token uuid,
 fingerprint text, started_at timestamptz, attempts integer NOT NULL DEFAULT 0,
 status text, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(kind, request_id))`);
  }
  async down(queryRunner) {
    await queryRunner.query('DROP TABLE email_delivery');
  }
}

module.exports = { EmailDelivery1798800000001 };
