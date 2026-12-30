import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join, sep } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const fromClient = createRequire(join(root, 'client/package.json'));
const ts = fromClient('typescript');
const prettier = fromClient('prettier');
const write = process.argv.includes('--write');
const errors = [];
const read = (path) =>
  readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n');

async function loadModule(path) {
  const { outputText } = ts.transpileModule(read(path), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  });

  return import(
    'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
  );
}

function compare(label, actual, expected) {
  const seen = new Set();

  for (const item of actual) {
    if (seen.has(item)) {
      errors.push(`${label}: duplicate ${item}`);
    }

    seen.add(item);

    if (!expected.includes(item)) {
      errors.push(`${label}: unexpected ${item}`);
    }
  }

  for (const item of expected) {
    if (!seen.has(item)) {
      errors.push(`${label}: missing ${item}`);
    }
  }
}

const constants = 'server/libs/constants/src/lib/';
const source = constants + 'dashboard-permissions.ts';
const { PERMISSION } = await loadModule(constants + 'enum/role.enum.ts');
const policy = await loadModule(source);
const {
  dashboardPages,
  permissionDestinations,
  dashboardPermission,
  permissionRows,
  permissionActions,
  requiredPermissions,
  applyPermissionChanges,
} = policy;
const codes = Object.values(PERMISSION);
const uiCodes = permissionDestinations.map(dashboardPermission);
const actions = ['view', 'create', 'edit', 'delete'];
const mapped = new Set(['media.get_by_id']);

compare(
  'Dashboard routes',
  uiCodes,
  codes.filter((code) => code.startsWith('UI:dashboard')),
);
compare('Actions', permissionActions, actions);

const directory = 'client/app/[locale]/dashboard';
const routes = new Set();

for (const file of readdirSync(join(root, directory), { recursive: true })) {
  if (!/(^|[\\/])page\.tsx$/.test(file)) {
    continue;
  }

  const segments = file
    .split(sep)
    .slice(0, -1)
    .filter((part) => !part.startsWith('('));
  const page = segments[0] ?? 'overview';
  const path = join(directory, file);
  const route = ts.createSourceFile(
    path,
    read(path),
    ts.ScriptTarget.Latest,
    true,
  );
  const destinations = [];

  function visit(node) {
    if (
      (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
      ['PageAccess', 'PaymentPage'].includes(node.tagName.getText(route))
    ) {
      const prop = node.attributes.properties.find(
        (item) =>
          ts.isJsxAttribute(item) && item.name.getText(route) === 'destination',
      );
      destinations.push(prop?.initializer?.text);
    }

    ts.forEachChild(node, visit);
  }

  visit(route);

  if (destinations.length !== 1 || destinations[0] !== page) {
    errors.push(`${path}: expected destination="${page}"`);
  }

  if (segments.length < 2 && page !== 'notifications') {
    routes.add(page);
  }
}

compare('Dashboard pages', [...routes], permissionDestinations);

for (const locale of ['vi', 'en']) {
  const { dashboard } = JSON.parse(read(`client/messages/${locale}.json`));

  for (const page of permissionDestinations) {
    const { group } = dashboardPages[page];

    if (!dashboard.nav[page] || (group && !dashboard[group])) {
      errors.push(`${locale}: missing navigation label for ${page}`);
    }
  }
}

for (const folder of ['client/features', 'client/app']) {
  for (const file of readdirSync(join(root, folder), { recursive: true })) {
    if (!/\.tsx?$/.test(file)) {
      continue;
    }

    const path = join(folder, file);
    const sourceText = read(path);

    if (!sourceText.includes('.can(') && !sourceText.includes('.includes(')) {
      continue;
    }

    const tree = ts.createSourceFile(
      path,
      sourceText,
      ts.ScriptTarget.Latest,
      true,
    );
    function checkCall(node) {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression)
      ) {
        const { expression, name } = node.expression;
        const [argument] = node.arguments;
        const isCheck =
          name.text === 'can' ||
          (name.text === 'includes' &&
            /(^|\.)permissions$/.test(expression.getText(tree)));

        if (
          isCheck &&
          argument &&
          ts.isStringLiteralLike(argument) &&
          !codes.includes(argument.text)
        ) {
          errors.push(path + ': unknown permission ' + argument.text);
        }
      }

      ts.forEachChild(node, checkCall);
    }

    checkCall(tree);
  }
}

const owners = new Map();

for (const { page, actions: cells } of permissionRows) {
  const access = dashboardPermission(page);
  const config = dashboardPages[page];

  for (const field of Object.keys(config)) {
    if (
      !['group', 'read', 'details', 'create', 'edit', 'delete'].includes(field)
    ) {
      errors.push(`${page}: unsupported field ${field}`);
    }
  }

  for (const [action, permissions] of Object.entries(cells)) {
    if (!permissions.length) {
      continue;
    }

    const granted = applyPermissionChanges(
      [],
      new Map(permissions.map((code) => [code, true])),
    );
    const expectedGrants = [
      access,
      ...cells.view,
      ...permissions,
      ...(config.read ?? []),
      ...(config.details ?? []),
    ];
    const revoked = applyPermissionChanges(granted, new Map([[access, false]]));

    if (
      expectedGrants.some((code) => !granted.includes(code)) ||
      revoked.length ||
      uiCodes.some((code) => code !== access && granted.includes(code))
    ) {
      errors.push(`${page}.${action}: incorrect view dependency or revocation`);
    }

    for (const code of permissions) {
      if (owners.has(code)) {
        errors.push(
          `${code} belongs to both ${owners.get(code)} and ${page}.${action}`,
        );
      }

      owners.set(code, page + '.' + action);
      mapped.add(code);

      for (const dependency of requiredPermissions.get(code) ?? []) {
        mapped.add(dependency);
      }
    }
  }
}

compare('Backend permission catalog', codes, [...mapped]);
const generated = 'client/features/dashboard/permissions.generated.ts';
const expected = await prettier.format(read(source), { parser: 'typescript' });
const seedPath = 'server/apps/identity/src/seeds/role.json';
const seed = JSON.parse(read(seedPath));
const admin = seed.data.find((role) => role.name === 'administrator');

if (write && !errors.length) {
  writeFileSync(join(root, generated), expected);
  const permissions = [
    ...new Set([
      ...admin.permissions.filter((code) => codes.includes(code)),
      ...codes,
    ]),
  ];

  if (JSON.stringify(admin.permissions) !== JSON.stringify(permissions)) {
    admin.permissions = permissions;
    writeFileSync(
      join(root, seedPath),
      await prettier.format(JSON.stringify(seed), { parser: 'json' }),
    );
  }
} else {
  compare('Administrator seed', admin.permissions, codes);

  if (read(generated) !== expected) {
    errors.push(
      'Outdated dashboard permissions. Run npm run generate:permissions in server/.',
    );
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(
    `Verified ${permissionDestinations.length} pages, ${actions.length} actions and ${codes.length} permission codes.`,
  );
}
