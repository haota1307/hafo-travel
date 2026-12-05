const { randomUUID } = require('node:crypto');

class SeedPublicTours1796256000001 {
  async up(queryRunner) {
    const tours = require('./data/tours.json');

    for (const { slug, locales } of tours) {
      const [tour] = await queryRunner.query(
        `INSERT INTO tours (id, slug)
         VALUES ($1, $2)
         ON CONFLICT (slug) DO NOTHING
         RETURNING id`,
        [randomUUID(), slug],
      );

      if (!tour) {
        continue;
      }

      for (const locale of ['vi', 'en']) {
        await queryRunner.query(
          `INSERT INTO tour_locales (
            tour_id, locale, version, draft_page, published_page, published_at
          ) VALUES ($1, $2, 1, $3, $3, CURRENT_TIMESTAMP)`,
          [tour.id, locale, JSON.stringify(locales[locale])],
        );
      }
    }
  }

  down() {
    return Promise.resolve();
  }
}

module.exports = { SeedPublicTours1796256000001 };
