class InquiryFollowUp1796256000064 {
  name = 'InquiryFollowUp1796256000064';

  async up(queryRunner) {
    await queryRunner.query(`
      CREATE SEQUENCE notification_work_version;
      ALTER TABLE inquiries ADD COLUMN reminded_follow_up date
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE inquiries DROP COLUMN reminded_follow_up;
      DROP SEQUENCE notification_work_version
    `);
  }
}

module.exports = { InquiryFollowUp1796256000064 };
