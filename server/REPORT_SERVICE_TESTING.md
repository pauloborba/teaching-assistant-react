# Class performance report — service tests

The service acceptance specification is `client/src/features/server-performance-report.feature` (9 scenarios, 16 cases). Its step definitions are `client/src/step-definitions/report-service-steps.ts`. They use a fresh `ReportServiceSession` from `server/src/__tests__/support/reportServiceSession.ts` for every scenario.

## Run from the repository root

Install the existing workspace dependencies first. No new dependency is required. These service tests need neither the React development server nor the Express development server running.

```sh
npm run test:cucumber --prefix client -- --profile report --tags "@report-service" --dry-run
npm run test:cucumber --prefix client -- --profile report --tags "@report-service"
npm test --prefix server -- --runInBand Report.test.ts
npm test --prefix server -- --runInBand
npm run build --prefix server
npm test --prefix client -- --watchAll=false --runInBand
npm run build --prefix client
```

Use the existing corrected Cucumber script in the client workspace. Do not add `@server` to the report service scenarios: it activates an unrelated student management cleanup hook. The GUI tests (`@report-gui`) still require the React development server and use isolated HTTP fixtures, as described in `client/REPORT_GUI_TESTING.md`.

## Scope and isolation

- `Given`: populate actual `StudentSet`, `Classes`, `Class` and `Enrollment` objects. Stored averages and the immutable calculation specification are prepared directly because their independent calculation workflows are not under test here. The same student can be enrolled in distinct classes without duplication in `StudentSet`.
- `When`: Supertest sends GET requests to the real Express application returned by `createApp`. No mock of `Report`, router or error middleware is used. Supertest manages the temporary HTTP listener; no fixed server port is needed.
- `Then`: compare status, JSON content type, scalar values with their actual types, exact student and goal arrays irrespective of order, exact error body, and the timestamp within the request interval. State snapshots compare all stored students, classes, weights and enrollments for the scenarios requiring a read-only operation.
- The repository is `InMemoryOnlyRepository`, so no scenario reads or writes `app-data.json`. The Cucumber World contains only the state of the current scenario. There is no shared browser or persistent server to clean up.
- The client Cucumber runner loads the server test helper only when a report service or report E2E scenario starts. This avoids bringing server source into the React compilation graph. The helper is TypeScript loaded through the existing `ts-node/register` configuration.

`server/src/__tests__/Report.test.ts` exercises model behavior not tied to HTTP: regeneration after evaluation edits/removals, count consistency, stored-average precedence, non-mutation, independent output, serialization and configured goal points. Existing API regression tests remain in `classes.api.test.ts` and the empty-report model test remains in `models.test.ts`.

The client contract uses a string for `generatedAt` (server domain still uses `Date`); optional comparison fields remain optional. The class service continues to use the common HTTP client. Its Jest tests assert JSON response and server error propagation.

The service suite intentionally does not redefine the comparison-specific metrics or settle the open domain questions documented in the feature. It is not a browser-to-server end-to-end suite. For browser-to-server integration, see [the E2E guide](../client/REPORT_E2E_TESTING.md).
