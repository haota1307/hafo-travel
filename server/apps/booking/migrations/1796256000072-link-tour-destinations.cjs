class LinkTourDestinations1796256000072 {
  async up(runner) {
    await runner.query(`
      CREATE TABLE tour_destinations (
        tour_id uuid NOT NULL,
        locale varchar(2) NOT NULL,
        published boolean NOT NULL,
        destination_id uuid NOT NULL REFERENCES destinations(id),
        position integer NOT NULL,
        PRIMARY KEY (tour_id, locale, published, destination_id),
        UNIQUE (tour_id, locale, published, position),
        FOREIGN KEY (tour_id, locale) REFERENCES tour_locales(tour_id, locale) ON DELETE CASCADE
      );

      CREATE INDEX tour_destinations_by_destination ON tour_destinations(destination_id, locale, published);

      CREATE FUNCTION link_legacy_tour_destinations() RETURNS void LANGUAGE sql AS $$
        WITH labels AS (
          SELECT content.tour_id, content.locale, state.published,
            lower(btrim(state.page->>'locationLabel')) AS label
          FROM tour_locales content JOIN tours ON tours.id = content.tour_id
          CROSS JOIN LATERAL (VALUES (false, content.draft_page), (true, content.published_page)) AS state(published, page)
          WHERE tours.deleted_at IS NULL AND NOT (state.page ? 'destinationIds')
            AND NOT EXISTS (
              SELECT 1 FROM tour_destinations link WHERE link.tour_id = content.tour_id
              AND link.locale = content.locale AND link.published = state.published
            )
          FOR SHARE OF content, tours
        )
        INSERT INTO tour_destinations (tour_id, locale, published, destination_id, position)
        SELECT labels.tour_id, labels.locale, labels.published, (array_agg(d.id))[1], 1
        FROM labels JOIN destinations d ON
          labels.label IN (lower(d.name_vi), lower(d.name_en)) OR
          regexp_replace(labels.label, ',[[:space:]]*(việt nam|vietnam)$', '') IN (lower(d.name_vi), lower(d.name_en))
        GROUP BY labels.tour_id, labels.locale, labels.published
        HAVING count(*) = 1 AND bool_and(d.active)
        ON CONFLICT DO NOTHING
      $$;

      SELECT link_legacy_tour_destinations();
    `);
  }

  async down(runner) {
    await runner.query(
      'DROP FUNCTION link_legacy_tour_destinations(); DROP TABLE tour_destinations',
    );
  }
}

module.exports = { LinkTourDestinations1796256000072 };
