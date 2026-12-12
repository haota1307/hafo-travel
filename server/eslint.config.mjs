import nx from '@nx/eslint-plugin';

const moduleBoundaries = {
  enforceBuildableLibDependency: true,
  allow: ['^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$'],
  depConstraints: [
    {
      sourceTag: '*',
      onlyDependOnLibsWithTags: ['*'],
    },
  ],
};

const appModuleBoundaries = {
  ...moduleBoundaries,
  allowCircularSelfDependency: true,
};

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    ignores: ['**/dist', '**/out-tsc'],
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': ['error', moduleBoundaries],
    },
  },
  {
    basePath: import.meta.dirname,
    files: ['apps/*/{src,tests}/**/*.ts'],
    rules: {
      '@nx/enforce-module-boundaries': ['error', appModuleBoundaries],
    },
  },
  {
    files: [
      '**/*.ts',
      '**/*.tsx',
      '**/*.cts',
      '**/*.mts',
      '**/*.js',
      '**/*.jsx',
      '**/*.cjs',
      '**/*.mjs',
    ],
    rules: {
      curly: ['error', 'all'],
      'padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: '*', next: 'return' },
        { blankLine: 'always', prev: ['function', 'class'], next: '*' },
        {
          blankLine: 'always',
          prev: '*',
          next: ['if', 'for', 'while', 'do', 'try', 'switch'],
        },
        {
          blankLine: 'always',
          prev: ['if', 'for', 'while', 'do', 'try', 'switch'],
          next: '*',
        },
        { blankLine: 'any', prev: 'if', next: 'if' },
      ],
    },
  },
  {
    basePath: import.meta.dirname,
    files: [
      'apps/bff/tests/account-email-outbox-mongo.spec.ts',
      'apps/bff/tests/account-invitation-mongo.spec.ts',
    ],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          ...appModuleBoundaries,
          allow: [
            '@audit/audit.module',
            '@identity/audit-outbox/services/audit-outbox.publisher',
            '@identity/auth/auth.module',
            '@identity/email-outbox/services/email-outbox.publisher',
            '@notification/notification.module',
          ],
        },
      ],
    },
  },
  {
    basePath: import.meta.dirname,
    files: ['apps/bff/tests/audit-outbox-mongo.spec.ts'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          ...appModuleBoundaries,
          allow: [
            '@audit/audit.module',
            '@identity/audit-outbox/repositories/audit-outbox.repository',
            '@identity/audit-outbox/services/audit-outbox.publisher',
            '@identity/audit-outbox/services/audit-outbox.service',
          ],
        },
      ],
    },
  },
  {
    basePath: import.meta.dirname,
    files: ['apps/bff/tests/identity-http.spec.ts'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          ...appModuleBoundaries,
          allow: [
            '@identity/audit-outbox/services/audit-outbox.service',
            '@identity/auth/controllers/auth.controller',
            '@identity/auth/services/auth.service',
            '@identity/role/controllers/role.controller',
            '@identity/role/repositories/role.repository',
            '@identity/role/services/role.service',
            '@identity/user/controllers/customer.controller',
            '@identity/user/controllers/user.controller',
            '@identity/user/repositories/user.repository',
            '@identity/user/services/managed-account.service',
            '@identity/user/services/user.service',
          ],
        },
      ],
    },
  },
  {
    basePath: import.meta.dirname,
    files: ['apps/bff/tests/website-content-create-http.spec.ts'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          ...appModuleBoundaries,
          allow: [
            '@identity/user/services/managed-account.service',
            '@identity/user/user.module',
            '@identity/website-content/website-content.module',
          ],
        },
      ],
    },
  },
  {
    basePath: import.meta.dirname,
    files: ['apps/bff/tests/tour-create-http.spec.ts'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          ...appModuleBoundaries,
          allow: [
            '@booking/catalog/controllers/catalog.controller',
            '@booking/catalog/entities/tour-locale.entity',
            '@booking/catalog/entities/tour.entity',
            '@booking/catalog/repositories/catalog.repository',
            '@booking/catalog/services/catalog.service',
            '@booking/catalog/services/tour-media.service',
            '@booking/test/booking-migrations',
          ],
        },
      ],
    },
  },
  {
    basePath: import.meta.dirname,
    files: ['apps/bff/tests/departure-create-http.spec.ts'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          ...appModuleBoundaries,
          allow: [
            '@booking/catalog/entities/tour.entity',
            '@booking/departure/controllers/departure.controller',
            '@booking/departure/entities/departure.entity',
            '@booking/departure/repositories/departure.repository',
            '@booking/departure/services/departure.service',
            '@booking/test/booking-migrations',
          ],
        },
      ],
    },
  },
  {
    basePath: import.meta.dirname,
    files: ['apps/bff/tests/inquiry-create-http.spec.ts'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          ...appModuleBoundaries,
          allow: [
            '@booking/catalog/entities/tour.entity',
            '@booking/inquiry/controllers/inquiry.controller',
            '@booking/inquiry/entities/inquiry.entity',
            '@booking/inquiry/repositories/inquiry.repository',
            '@booking/inquiry/services/inquiry.service',
            '@booking/test/booking-migrations',
          ],
        },
      ],
    },
  },
];
