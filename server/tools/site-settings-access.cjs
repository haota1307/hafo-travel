const {
  AuthToolError,
  grantAdministratorPermissions,
  reportFailure,
} = require('./identity-db.cjs');

async function migrate() {
  if (process.argv.length !== 3 || process.argv[2] !== 'migrate') {
    throw new AuthToolError(
      'Usage: node tools/site-settings-access.cjs migrate',
    );
  }

  await grantAdministratorPermissions([
    'UI:dashboard/site-settings',
    'site-settings.update',
    'media.upload',
  ]);
  process.stdout.write(
    'The administrator can edit website settings and upload images.\n',
  );
}

migrate().catch(reportFailure);
