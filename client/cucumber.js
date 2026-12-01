// The steps use CommonJS so ts-node can import the project's TypeScript modules.
process.env.TS_NODE_PROJECT = process.env.TS_NODE_PROJECT || 'tsconfig.test.json';
// Resolve the client workspace compiler, not the root workspace compiler.
process.env.TS_NODE_COMPILER = process.env.TS_NODE_COMPILER || require.resolve('typescript', { paths: [__dirname] });

const shared = {
  require: ['src/step-definitions/**/*.ts'],
  requireModule: ['ts-node/register'],
  format: [
    'progress-bar',
    'json:reports/cucumber_report.json',
    'html:reports/cucumber_report.html'
  ],
  formatOptions: { snippetInterface: 'async-await' }
};

module.exports = {
  default: {
    ...shared,
    paths: ['src/features/*student-management.feature'],
    require: ['src/step-definitions/student-steps.ts', 'src/step-definitions/server-student-steps.ts']
  },
  // Report suites are opt-in; the E2E suite requires a dedicated React build.
  report: {
    ...shared,
    paths: [
      'src/features/performance-report.feature',
      'src/features/server-performance-report.feature',
      'src/features/report-e2e.feature'
    ],
    require: [
      'src/step-definitions/report-steps.ts',
      'src/step-definitions/report-service-steps.ts',
      'src/step-definitions/report-e2e-steps.ts'
    ]
  },
  // These scenarios start and stop their own API on port 3005.
  correlacao: {
    ...shared,
    paths: ['src/features/correlation-gui.feature']
  },
  'correlation-api': {
    ...shared,
    paths: ['../features/correlationsAPI.feature'],
    require: ['src/step-definitions/correlation-api-steps.ts'],
    format: ['summary']
  }
};
