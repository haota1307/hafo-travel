const { existsSync, readdirSync } = require('node:fs');
const { join } = require('node:path');

const apps = readdirSync('apps').filter((name) =>
  existsSync(join('apps', name, 'project.json')),
);
const entrypoints = apps.map((name) => join('dist', 'apps', name, 'main.js'));
const missing = entrypoints.filter((file) => !existsSync(file));

if (missing.length) {
  console.error(`Missing: ${missing.join(', ')}. Run npm run build first.`);
  process.exit(1);
}
