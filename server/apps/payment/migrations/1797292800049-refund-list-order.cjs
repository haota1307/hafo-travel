class RefundListOrder1797292800049 {
  async up(queryRunner) {
    await queryRunner.query(
      'CREATE INDEX payment_refunds_list_order ON payment_refunds (occurred_at DESC, id DESC)',
    );
  }

  async down(queryRunner) {
    await queryRunner.query('DROP INDEX payment_refunds_list_order');
  }
}

module.exports = { RefundListOrder1797292800049 };
