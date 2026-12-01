const {
  AuthToolError,
  grantAdministratorPermissions,
  reportFailure,
} = require('./identity-db.cjs');

async function migrate() {
  if (process.argv.length !== 3 || process.argv[2] !== 'migrate') {
    throw new AuthToolError('Usage: node tools/inquiry-access.cjs migrate');
  }

  await grantAdministratorPermissions([
    'UI:dashboard/inquiries',
    'inquiry.get_all',
    'inquiry.create',
    'inquiry.update',
    'inquiry.delete',
  ]);
  process.stdout.write('The administrator can manage inquiries.\n');
}

migrate().catch(reportFailure);
