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

const departureTestImports = [
  '@booking/departure-operations/controllers/departure-notifications.controller',
  '@booking/departure-operations/controllers/departure-operations.controller',
  '@booking/departure-operations/controllers/departure-readiness.controller',
  '@booking/departure-operations/repositories/departure-notifications.repository',
  '@booking/departure-operations/repositories/departure-operations.repository',
  '@booking/departure-operations/repositories/departure-operator.repository',
  '@booking/departure-operations/services/automatic-departure-reminders.service',
  '@booking/departure-operations/services/departure-task-reminders.service',
  '@booking/departure-operations/services/departure-notification-policy',
  '@booking/departure-operations/services/departure-notifications.publisher',
  '@booking/departure-operations/services/departure-notifications.service',
  '@booking/departure-operations/services/departure-operations.service',
  '@booking/departure/controllers/departure.controller',
  '@booking/departure/repositories/departure.repository',
  '@booking/departure/services/departure.service',
  '@notification/services/notification.service',
];

function createTestBoundaryRule(files, allow) {
  return {
    basePath: import.meta.dirname,
    files,
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        { ...appModuleBoundaries, allow },
      ],
    },
  };
}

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
    files: ['**/*.{ts,tsx,cts,mts}'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'error',
    },
  },
  {
    basePath: import.meta.dirname,
    files: ['{apps,libs}/*/src/**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-unnecessary-condition': 'warn',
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
  createTestBoundaryRule(
    ['apps/bff/tests/fixtures/notification.fixture.ts'],
    [
      '@notification/inbox.module',
      '@notification/repositories/inbox-database',
      '@notification/services/notification-retention',
      '@notification/migrations/1798416000000-notifications.cjs',
      '@notification/migrations/1798416000007-notification-work.cjs',
      '@notification/migrations/1798416000008-notification-preferences.cjs',
    ],
  ),
  createTestBoundaryRule(['libs/kafka/tests/**/*.ts'], ['@common/kafka']),
  createTestBoundaryRule(
    ['apps/bff/tests/audit-history-fixture.ts'],
    ['@audit/audit.module'],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/media-audit.spec.ts'],
    ['@media/media.module', '@media/providers/cloudinary.provider'],
  ),
  createTestBoundaryRule(
    [
      'apps/payment/tests/payment-request-audit.spec.ts',
      'apps/payment/tests/payment-reconciliation-audit.spec.ts',
    ],
    ['@bff/test/audit-history-fixture', '@bff/test/audit-kafka-fixture'],
  ),
  createTestBoundaryRule(
    ['apps/payment/tests/payment-http-fixture.ts'],
    ['@bff/payment/payment.module'],
  ),
  createTestBoundaryRule(
    ['libs/kafka/tests/payment-saga.spec.ts'],
    ['@common/kafka', '@common/saga-orchestration'],
  ),
  createTestBoundaryRule(
    ['libs/saga-orchestration/tests/**/*.ts'],
    ['@common/saga-orchestration'],
  ),
  createTestBoundaryRule(
    [
      'apps/bff/tests/account-email-outbox-mongo.spec.ts',
      'apps/bff/tests/account-invitation-mongo.spec.ts',
    ],
    [
      '@audit/audit.module',
      '@identity/audit-outbox/services/audit-outbox.publisher',
      '@identity/auth/auth.module',
      '@identity/email-outbox/services/email-outbox.publisher',
      '@identity/notification-outbox/notification-outbox.module',
    ],
  ),
  createTestBoundaryRule(
    [
      'apps/bff/tests/audit-history.spec.ts',
      'apps/bff/tests/audit-outbox-mongo.spec.ts',
    ],
    [
      '@audit/audit.module',
      '@audit/consumers/audit-submission.consumer',
      '@identity/audit-outbox/consumers/audit-receipt.consumer',
      '@identity/audit-outbox/repositories/audit-outbox.repository',
      '@identity/audit-outbox/services/audit-outbox.publisher',
      '@identity/audit-outbox/services/audit-outbox.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/site-settings-audit.spec.ts'],
    [
      '@identity/audit-outbox/services/audit-outbox.publisher',
      '@identity/site-settings/site-settings.module',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/identity-http.spec.ts'],
    [
      '@identity/audit-outbox/services/audit-outbox.service',
      '@identity/auth/controllers/auth.controller',
      '@identity/auth/services/auth.service',
      '@identity/role/controllers/role.controller',
      '@identity/role/repositories/role.repository',
      '@identity/role/services/role.service',
      '@identity/user/controllers/customer.controller',
      '@identity/user/controllers/user.controller',
      '@identity/user/repositories/user.repository',
      '@identity/user/services/account-profile.service',
      '@identity/user/services/managed-account.service',
      '@identity/user/services/user.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/website-content-create-http.spec.ts'],
    [
      '@audit/audit.module',
      '@identity/user/services/managed-account.service',
      '@identity/user/user.module',
      '@identity/website-content/website-content.module',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/tour-create-http.spec.ts'],
    [
      '@booking/catalog/controllers/age-policy.controller',
      '@booking/catalog/repositories/age-policy.repository',
      '@booking/catalog/services/age-policy.service',
      '@booking/catalog/controllers/meeting-point.controller',
      '@booking/catalog/repositories/meeting-point.repository',
      '@booking/catalog/services/meeting-point.service',
      '@booking/catalog/controllers/destination.controller',
      '@booking/catalog/repositories/destination.repository',
      '@booking/catalog/services/destination.service',
      '@booking/catalog/controllers/catalog.controller',
      '@booking/catalog/repositories/catalog.repository',
      '@booking/catalog/services/catalog.service',
      '@booking/catalog/services/tour-media.service',
      '@booking/common/booking-clock',
      '@booking/test/booking-migrations',
    ],
  ),
  createTestBoundaryRule(
    [
      'apps/bff/tests/sagas-http.spec.ts',
      'apps/bff/tests/saga-notifications-http.spec.ts',
    ],
    [
      '@booking/config/saga.configuration',
      '@booking/reservation/services/booking-payment.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/fixtures/booking.fixture.ts'],
    [
      '@booking/catalog/services/tour-media.service',
      '@booking/common/booking-clock',
      '@booking/reservation/repositories/booking-expiry.repository',
      '@booking/reservation/repositories/reservation-read.repository',
      '@booking/reservation/controllers/reservation.controller',
      '@booking/reservation/repositories/reservation.repository',
      '@booking/reservation/services/reservation.service',
      '@booking/reservation/services/booking-change.service',
      '@booking/reservation/services/booking-payment-sync.service',
      '@booking/reservation/services/tour-review.service',
      '@booking/reservation/services/booking-hold.service',
      '@booking/reservation/services/saga-intervention.service',
      '@booking/reservation/services/booking-hold-expiry.service',
      '@booking/reservation/services/booking-payment.service',
      '@booking/reservation/services/booking-refund.service',
      '@booking/reservation/services/booking-payment-updates.service',
      '@booking/reservation/sagas/booking-saga.providers',
      '@booking/test/booking-migrations',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/assistant-http.spec.ts'],
    [
      '@ai-agent/agent/agent.module',
      '@ai-agent/config/agent.configuration',
      '@ai-agent/tools/services/knowledge.service',
      '@ai-agent/tools/knowledge.consumer',
      '@ai-agent/migrations/index.cjs',
      '@booking/catalog/controllers/cart.controller',
      '@booking/catalog/controllers/catalog.controller',
      '@booking/catalog/repositories/cart.repository',
      '@booking/catalog/repositories/catalog.repository',
      '@booking/catalog/services/cart.service',
      '@booking/catalog/services/catalog.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/customer-booking-create-http.spec.ts'],
    [
      '@booking/catalog/controllers/cart.controller',
      '@booking/catalog/repositories/cart.repository',
      '@booking/catalog/services/cart.service',
      '@booking/catalog/repositories/catalog.repository',
      '@booking/catalog/services/catalog.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/public-booking-selection-http.spec.ts'],
    [
      '@booking/catalog/controllers/catalog.controller',
      '@booking/catalog/repositories/catalog.repository',
      '@booking/catalog/services/catalog.service',
      '@booking/catalog/services/tour-media.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/customer-bookings-http.spec.ts'],
    [
      '@booking/catalog/controllers/catalog.controller',
      '@booking/catalog/repositories/catalog.repository',
      '@booking/catalog/services/catalog.service',
      '@booking/departure-operations/controllers/departure-operations.controller',
      '@booking/departure-operations/controllers/departure-readiness.controller',
      '@booking/departure-operations/repositories/departure-operations.repository',
      '@booking/departure-operations/repositories/departure-operator.repository',
      '@booking/departure-operations/services/departure-operations.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/fixtures/account-email.fixture.ts'],
    [
      '@identity/email-outbox/services/email-outbox.publisher',
      '@notification/services/notification.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/workflow-broker.spec.ts'],
    [
      '@booking/departure-operations/controllers/email-source.controller',
      '@booking/departure-operations/services/departure-notifications.publisher',
      '@notification/consumers/email.consumer',
      '@notification/repositories/inbox-database',
      '@notification/services/notification.service',
      '@notification/migrations/1798800000001-email-delivery.cjs',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/fixtures/booking-email.fixture.ts'],
    [
      '@booking/departure-operations/services/departure-notifications.publisher',
      '@notification/consumers/email.consumer',
      '@notification/repositories/inbox-database',
      '@booking/reservation/repositories/booking-email-outbox.repository',
      '@booking/reservation/services/booking-email.publisher',
      '@notification/services/notification.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/payment/tests/customer-payment-email-http.spec.ts'],
    [
      '@bff/booking/controllers/customer-booking-payments.controller',
      '@bff/booking/controllers/customer-bookings.controller',
      '@bff/payment/controllers/payment-create.controller',
      '@bff/test/fixtures/booking-email.fixture',
      '@bff/test/fixtures/booking.fixture',
      '@booking/reservation/controllers/booking-payment.controller',
      '@booking/reservation/payment-topics',
      '@booking/reservation/repositories/booking-payment.repository',
      '@booking/reservation/services/booking-payment.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/payment/tests/booking-payment.fixture.ts'],
    [
      '@booking/common/booking-clock',
      '@booking/reservation/consumers/payment.consumer',
      '@booking/reservation/repositories/booking-payment.repository',
      '@booking/reservation/services/booking-payment.service',
      '@booking/reservation/sagas/booking-saga.providers',
      '@booking/reservation/services/booking-payment-updates.service',
      '@booking/reservation/services/booking-receipt.service',
      '@booking/reservation/services/booking-refund.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/payment/tests/transaction-notifications-http.spec.ts'],
    [
      '@bff/test/fixtures/notification.fixture',
      '@bff/test/fixtures/booking.fixture',
    ],
  ),
  createTestBoundaryRule(
    ['apps/payment/tests/customer-payment-reminder-http.spec.ts'],
    [
      '@bff/test/fixtures/notification.fixture',
      '@bff/booking/controllers/customer-booking-payments.controller',
      '@bff/booking/controllers/customer-bookings.controller',
      '@bff/test/fixtures/booking-email.fixture',
      '@bff/test/fixtures/booking.fixture',
      '@booking/reservation/controllers/booking-payment.controller',
      '@booking/reservation/repositories/booking-payment.repository',
      '@booking/reservation/services/booking-payment.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/payment/tests/customer-booking-cancel-http.spec.ts'],
    [
      '@bff/booking/controllers/customer-booking-payments.controller',
      '@bff/booking/controllers/customer-bookings.controller',
      '@bff/payment/controllers/payment-create.controller',
      '@bff/payment/controllers/payment-read.controller',
      '@bff/test/fixtures/booking.fixture',
      '@booking/reservation/controllers/booking-payment.controller',
      '@booking/reservation/repositories/booking-payment.repository',
      '@booking/reservation/services/booking-payment.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/payment/tests/customer-booking-payment-http.spec.ts'],
    [
      '@bff/booking/controllers/customer-booking-payments.controller',
      '@bff/booking/controllers/customer-bookings.controller',
      '@bff/booking/controllers/customer-payment-events.controller',
      '@bff/booking/controllers/sagas.controller',
      '@bff/booking/services/customer-payment-events.service',
      '@bff/payment/controllers/payment-create.controller',
      '@bff/payment/controllers/payment-read.controller',
      '@bff/payment/controllers/payment-reconciliation.controller',
      '@bff/test/fixtures/booking.fixture',
      '@bff/test/fixtures/notification.fixture',
      '@booking/reservation/controllers/booking-payment.controller',
      '@booking/reservation/repositories/booking-payment.repository',
      '@booking/reservation/services/booking-payment.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/payment/tests/booking-payment-http.spec.ts'],
    [
      '@bff/booking/controllers/sagas.controller',
      '@bff/test/fixtures/notification.fixture',
      '@bff/audit/controllers/audit.controller',
      '@bff/booking/controllers/customer-bookings.controller',
      '@bff/booking/controllers/departure-operations.controller',
      '@bff/booking/controllers/departure-readiness.controller',
      '@booking/departure-operations/controllers/departure-operations.controller',
      '@booking/departure-operations/controllers/departure-readiness.controller',
      '@booking/departure-operations/repositories/departure-operations.repository',
      '@booking/departure-operations/repositories/departure-operator.repository',
      '@booking/departure-operations/services/departure-operations.service',
      '@bff/payment/controllers/payment-cancellation.controller',
      '@bff/payment/controllers/payment-create.controller',
      '@bff/payment/controllers/payment-read.controller',
      '@bff/payment/controllers/refund.controller',
      '@bff/test/audit-history-fixture',
      '@bff/test/audit-kafka-fixture',
      '@bff/test/fixtures/booking-audit.fixture',
      '@bff/test/fixtures/booking-email.fixture',
      '@bff/test/fixtures/booking.fixture',
      '@booking/reservation/controllers/booking-payment.controller',
      '@booking/reservation/payment-topics',
      '@booking/reservation/repositories/booking-payment.repository',
      '@booking/reservation/services/booking-payment.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/payment/tests/refund-attachments-http.spec.ts'],
    [
      '@bff/audit/controllers/audit.controller',
      '@bff/payment/controllers/payment-create.controller',
      '@bff/payment/controllers/refund-attachment.controller',
      '@bff/payment/controllers/refund.controller',
      '@bff/test/audit-history-fixture',
      '@bff/test/audit-kafka-fixture',
      '@bff/test/fixtures/booking.fixture',
      '@bff/test/fixtures/network.fixture',
      '@booking/reservation/controllers/booking-payment.controller',
      '@booking/reservation/repositories/booking-payment.repository',
      '@booking/reservation/services/booking-payment.service',
      '@media/refund-attachment.module',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/booking-overview-http.spec.ts'],
    [
      '@booking/departure/controllers/departure.controller',
      '@booking/departure/repositories/departure.repository',
      '@booking/departure/services/departure.service',
      '@booking/reservation/controllers/booking-overview.controller',
      '@booking/reservation/repositories/booking-overview.repository',
      '@booking/reservation/services/booking-overview.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/booking-inquiry-http.spec.ts'],
    [
      '@booking/test/booking-migrations',
      '@booking/inquiry/controllers/inquiry.controller',
      '@booking/inquiry/repositories/inquiry.repository',
      '@booking/inquiry/services/inquiry.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/departure-capacity-http.spec.ts'],
    [
      '@booking/departure/controllers/departure.controller',
      '@booking/departure/repositories/departure.repository',
      '@booking/departure/services/departure.service',
    ],
  ),
  createTestBoundaryRule(
    [
      'apps/bff/tests/departure-{attendance,automatic-reminders,gathering,manifest-export,manifest,operation-overview,operations,readiness}-http.spec.ts',
    ],
    departureTestImports,
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/departure-notifications-http.spec.ts'],
    [
      ...departureTestImports,
      '@booking/catalog/controllers/meeting-point.controller',
      '@booking/catalog/repositories/meeting-point.repository',
      '@booking/catalog/services/meeting-point.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/booking-change-departure-http.spec.ts'],
    [
      '@booking/catalog/controllers/catalog.controller',
      '@booking/catalog/repositories/catalog.repository',
      '@booking/catalog/services/catalog.service',
      '@booking/test/booking-migrations',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/customer-booking-edit-http.spec.ts'],
    ['@booking/migrations/1796256000047-booking-passenger-ids.cjs'],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/departure-meeting-http.spec.ts'],
    [
      '@booking/departure/controllers/departure.controller',
      '@booking/departure/repositories/departure.repository',
      '@booking/departure/services/departure.service',
      '@booking/catalog/controllers/meeting-point.controller',
      '@booking/catalog/repositories/meeting-point.repository',
      '@booking/catalog/services/meeting-point.service',
      '@booking/test/booking-migrations',
      '@booking/departure-operations/controllers/departure-operations.controller',
      '@booking/departure-operations/repositories/departure-operations.repository',
      '@booking/departure-operations/repositories/departure-operator.repository',
      '@booking/departure-operations/services/departure-operations.service',
    ],
  ),
  createTestBoundaryRule(
    ['apps/bff/tests/departure-create-http.spec.ts'],
    [
      '@booking/departure/controllers/departure.controller',
      '@booking/departure/repositories/departure.repository',
      '@booking/departure/services/departure.service',
      '@booking/common/booking-clock',
      '@booking/test/booking-migrations',
    ],
  ),
  createTestBoundaryRule(
    [
      'apps/bff/tests/inquiry-create-http.spec.ts',
      'apps/bff/tests/inquiry-notifications-http.spec.ts',
    ],
    [
      '@booking/inquiry/services/inquiry-follow-up.service',
      '@booking/inquiry/controllers/inquiry.controller',
      '@booking/inquiry/repositories/inquiry.repository',
      '@booking/inquiry/services/inquiry.service',
      '@booking/test/booking-migrations',
    ],
  ),
];
