class CreateToursAndDepartures1796256000000 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE tours (
        id uuid PRIMARY KEY,
        slug varchar(120) NOT NULL UNIQUE,
        sort_order integer GENERATED ALWAYS AS IDENTITY UNIQUE
      );

      CREATE TABLE tour_locales (
        tour_id uuid NOT NULL REFERENCES tours (id),
        locale varchar(2) NOT NULL CHECK (locale IN ('vi', 'en')),
        version bigint NOT NULL CHECK (version BETWEEN 1 AND 4294967295),
        draft_page jsonb NOT NULL,
        published_page jsonb,
        published_at timestamptz,
        PRIMARY KEY (tour_id, locale),
        CHECK ((published_page IS NULL) = (published_at IS NULL))
      );

      CREATE TABLE departures (
        id uuid PRIMARY KEY,
        code_number integer GENERATED ALWAYS AS IDENTITY UNIQUE,
        tour_id uuid NOT NULL REFERENCES tours (id),
        departure_date date NOT NULL CHECK (
          departure_date BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'
        ),
        capacity integer NOT NULL CHECK (capacity > 0),
        price_vnd bigint NOT NULL CHECK (price_vnd BETWEEN 0 AND 4294967295),
        status varchar(6) NOT NULL DEFAULT 'closed' CHECK (status IN ('open', 'closed'))
      );

      CREATE INDEX departures_by_date ON departures (departure_date, code_number);
      CREATE INDEX departures_by_tour_and_date ON departures (tour_id, departure_date) WHERE status = 'open';
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE departures, tour_locales, tours');
  }
}

module.exports = { CreateToursAndDepartures1796256000000 };
