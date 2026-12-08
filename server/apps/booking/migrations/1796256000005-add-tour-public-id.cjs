class AddTourPublicId1796256000005 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE tours
      ADD COLUMN public_id integer GENERATED ALWAYS AS IDENTITY UNIQUE
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('ALTER TABLE tours DROP COLUMN public_id');
  }
}

module.exports = { AddTourPublicId1796256000005 };
