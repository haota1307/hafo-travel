const {
  AuthToolError,
  grantAdministratorPermissions,
  reportFailure,
} = require('./identity-db.cjs');

async function migrate() {
  if (process.argv.length !== 3 || process.argv[2] !== 'migrate') {
    throw new AuthToolError('Usage: node tools/booking-access.cjs migrate');
  }

  await grantAdministratorPermissions([
    'UI:dashboard/tours',
    'tour.get_all',
    'tour.create',
    'tour.update',
    'tour.publish',
    'tour.delete',
    'UI:dashboard/departures',
    'departure.get_all',
    'departure.create',
    'departure.update',
    'departure.delete',
    'media.upload',
  ]);
  process.stdout.write('The administrator can manage tours and departures.\n');
}

migrate().catch(reportFailure);
