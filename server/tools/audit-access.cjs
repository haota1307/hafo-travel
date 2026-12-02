const {
  AuthToolError,
  grantAdministratorPermissions,
  reportFailure,
} = require('./identity-db.cjs');

const auditPermissions = ['UI:dashboard/audit-logs', 'audit.get_all'];

async function migrate() {
  if (process.argv.length !== 3 || process.argv[2] !== 'migrate') {
    throw new AuthToolError('Usage: node tools/audit-access.cjs migrate');
  }

  await grantAdministratorPermissions(auditPermissions);
  process.stdout.write('The administrator can view audit logs.\n');
}

migrate().catch(reportFailure);
