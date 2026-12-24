class DepartureTasks1796256000059 {
  name = 'DepartureTasks1796256000059';

  async up(queryRunner) {
    await queryRunner.query(`CREATE TABLE departure_tasks (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
sequence bigint GENERATED ALWAYS AS IDENTITY,
departure_id uuid NOT NULL REFERENCES departures(id),
kind text NOT NULL, content text NOT NULL,
operator_id text NOT NULL, operator_name text NOT NULL,
due_date date NOT NULL, booking_id uuid REFERENCES bookings(id),
amount_vnd bigint CHECK(amount_vnd >= 0),
status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','completed')),
result text, revision integer NOT NULL DEFAULT 1,
history jsonb NOT NULL
);
CREATE INDEX departure_tasks_by_departure ON departure_tasks(departure_id,sequence);
CREATE TABLE departure_task_proofs (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
task_id uuid NOT NULL REFERENCES departure_tasks(id),
proof text NOT NULL
);
CREATE INDEX departure_task_proofs_by_task ON departure_task_proofs(task_id);`);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE departure_task_proofs,departure_tasks');
  }
}

module.exports = { DepartureTasks1796256000059 };
