class PaymentAdjustments1797292800062 {
  async up(runner) {
    await runner.query(`CREATE TABLE payment_adjustments (
 booking_id uuid NOT NULL, sequence integer NOT NULL, command_id uuid UNIQUE NOT NULL,
 command jsonb NOT NULL, result jsonb, PRIMARY KEY(booking_id,sequence))`);
  }
  async down(runner) {
    await runner.query('DROP TABLE payment_adjustments');
  }
}
module.exports = { PaymentAdjustments1797292800062 };
