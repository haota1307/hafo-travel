class AddDeparturePricingAndInquirySelection1796256000004 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE departures
        ADD COLUMN child_price_vnd bigint CHECK (child_price_vnd BETWEEN 0 AND 4294967295),
        ADD COLUMN infant_price_vnd bigint CHECK (infant_price_vnd BETWEEN 0 AND 4294967295);

      ALTER TABLE tours
        ADD COLUMN child_min_age integer,
        ADD COLUMN adult_min_age integer,
        ADD CONSTRAINT tours_guest_age_rules_check CHECK (
          (child_min_age IS NULL AND adult_min_age IS NULL)
          OR (
            child_min_age IS NOT NULL AND adult_min_age IS NOT NULL
            AND child_min_age > 0 AND adult_min_age > child_min_age
          )
        );

      ALTER TABLE inquiries ADD COLUMN departure_selection jsonb;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE inquiries DROP COLUMN departure_selection;
      ALTER TABLE tours DROP COLUMN child_min_age, DROP COLUMN adult_min_age;
      ALTER TABLE departures DROP COLUMN child_price_vnd, DROP COLUMN infant_price_vnd;
    `);
  }
}

module.exports = { AddDeparturePricingAndInquirySelection1796256000004 };
