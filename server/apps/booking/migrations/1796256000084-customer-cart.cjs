class CustomerCart1796256000084 {
  name = 'CustomerCart1796256000084';

  async up(runner) {
    await runner.query(`
     CREATE TABLE customer_cart_items (
       customer_user_id text NOT NULL,
       departure_id uuid NOT NULL REFERENCES departures(id) ON DELETE CASCADE,
       quote jsonb NOT NULL,
       created_at timestamptz NOT NULL DEFAULT now(),
       PRIMARY KEY (customer_user_id,departure_id)
     )
   `);
  }

  async down(runner) {
    await runner.query('DROP TABLE customer_cart_items');
  }
}

module.exports = { CustomerCart1796256000084 };
