class TourAgePolicies1796256000083 {
  name = 'TourAgePolicies1796256000083';

  async up(runner) {
    await runner.query(`
      ALTER TABLE tours
        ADD COLUMN age_policy_id uuid REFERENCES age_policies(id),
        ADD COLUMN age_policy_source jsonb,
        ADD CONSTRAINT tours_age_policy_source CHECK (
          (age_policy_id IS NULL AND age_policy_source IS NULL)
          OR (age_policy_id IS NOT NULL AND age_policy_source IS NOT NULL
            AND age_policy_source->>'id' = age_policy_id::text)
        );
      CREATE INDEX tours_age_policy_id ON tours(age_policy_id);
      UPDATE tours
      SET child_min_age = 2, adult_min_age = 12
      WHERE child_min_age IS NULL;
      UPDATE tours
      SET age_policy_id = '50a38e38-7225-4ace-9651-ec95c7934e5c',
          age_policy_source = jsonb_build_object(
            'id', '50a38e38-7225-4ace-9651-ec95c7934e5c', 'name', 'Tiêu chuẩn',
            'childMinAge', 2, 'adultMinAge', 12
          )
      WHERE deleted_at IS NULL AND child_min_age = 2 AND adult_min_age = 12;
      ALTER TABLE tours
        ALTER COLUMN child_min_age SET NOT NULL,
        ALTER COLUMN adult_min_age SET NOT NULL;
      CREATE FUNCTION set_default_tour_ages() RETURNS trigger AS $$
      BEGIN
        SELECT id, child_min_age, adult_min_age, jsonb_build_object(
          'id', id, 'name', name, 'childMinAge', child_min_age, 'adultMinAge', adult_min_age
        )
        INTO STRICT NEW.age_policy_id, NEW.child_min_age, NEW.adult_min_age, NEW.age_policy_source
        FROM age_policies WHERE is_default;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
      CREATE TRIGGER default_tour_ages BEFORE INSERT ON tours
        FOR EACH ROW WHEN (NEW.child_min_age IS NULL AND NEW.adult_min_age IS NULL)
        EXECUTE FUNCTION set_default_tour_ages();
    `);
  }

  async down(runner) {
    await runner.query(`
      DROP TRIGGER default_tour_ages ON tours;
      DROP FUNCTION set_default_tour_ages();
      ALTER TABLE tours
        DROP COLUMN age_policy_id,
        DROP COLUMN age_policy_source,
        ALTER COLUMN child_min_age DROP NOT NULL,
        ALTER COLUMN adult_min_age DROP NOT NULL;
    `);
  }
}

module.exports = { TourAgePolicies1796256000083 };
