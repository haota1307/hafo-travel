const {
  AuthToolError,
  grantAdministratorPermissions,
  reportFailure,
} = require('./identity-db.cjs');

async function migrate() {
  if (process.argv.length !== 3 || process.argv[2] !== 'migrate') {
    throw new AuthToolError('Usage: node tools/media-access.cjs migrate');
  }

  await grantAdministratorPermissions(['media.upload', 'media.get_by_id']);
  process.stdout.write('The administrator can upload and read media.\n');
}

migrate().catch(reportFailure);
