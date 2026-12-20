class CashReceipts1797292800035 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE payments
        ALTER COLUMN bank_transfer DROP NOT NULL,
        ALTER COLUMN expires_at DROP NOT NULL,
        ADD CONSTRAINT payment_details_by_method CHECK (
          (method = 'transfer' AND bank_transfer IS NOT NULL AND expires_at IS NOT NULL)
          OR (method = 'cash' AND bank_transfer IS NULL AND expires_at IS NULL AND status IN ('SUCCEEDED','CANCELLED'))
        );
      ALTER TABLE incoming_transfers
        ADD COLUMN note text,
        ALTER COLUMN provider DROP NOT NULL,
        ALTER COLUMN provider_transaction_id DROP NOT NULL,
        ALTER COLUMN bank_code DROP NOT NULL,
        ALTER COLUMN account_number DROP NOT NULL,
        ALTER COLUMN content DROP NOT NULL,
        ADD CONSTRAINT receipt_details_by_source CHECK (
          (source = 'cash' AND payment_id IS NOT NULL AND provider IS NULL AND provider_transaction_id IS NULL
            AND bank_code IS NULL AND account_number IS NULL AND content IS NULL)
          OR (source <> 'cash' AND provider IS NOT NULL AND provider_transaction_id IS NOT NULL
            AND bank_code IS NOT NULL AND account_number IS NOT NULL AND content IS NOT NULL)
        );
      CREATE UNIQUE INDEX cash_receipt_per_payment ON incoming_transfers (payment_id) WHERE source = 'cash';
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DROP INDEX cash_receipt_per_payment;
      ALTER TABLE incoming_transfers
        DROP CONSTRAINT receipt_details_by_source,
        DROP COLUMN note,
        ALTER COLUMN provider SET NOT NULL,
        ALTER COLUMN provider_transaction_id SET NOT NULL,
        ALTER COLUMN bank_code SET NOT NULL,
        ALTER COLUMN account_number SET NOT NULL,
        ALTER COLUMN content SET NOT NULL;
      ALTER TABLE payments
        DROP CONSTRAINT payment_details_by_method,
        ALTER COLUMN bank_transfer SET NOT NULL,
        ALTER COLUMN expires_at SET NOT NULL;
    `);
  }
}

module.exports = { CashReceipts1797292800035 };
