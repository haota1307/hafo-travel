class CreateInquiries1796083200000 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE inquiries (
        id uuid PRIMARY KEY,
        name varchar(256) NOT NULL,
        email varchar(254),
        phone_number varchar(32),
        message text,
        retreat_slug varchar(120),
        status varchar(10) NOT NULL DEFAULT 'new',
        owner_user_id varchar(128),
        owner_name varchar(256),
        follow_up date,
        note text,
        created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT inquiries_status_check CHECK (status IN ('new', 'working', 'closed'))
      )
    `);
    await queryRunner.query(
      'CREATE INDEX inquiries_recent_idx ON inquiries (created_at DESC, id DESC)',
    );
    await queryRunner.query(
      'CREATE INDEX inquiries_status_idx ON inquiries (status)',
    );
    await queryRunner.query(
      'CREATE INDEX inquiries_owner_idx ON inquiries (owner_user_id)',
    );
    await queryRunner.query(
      "CREATE INDEX inquiries_follow_up_idx ON inquiries (follow_up) WHERE status <> 'closed'",
    );
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE inquiries');
  }
}

module.exports = { CreateInquiries1796083200000 };
