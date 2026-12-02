# Class performance report — service tests

The service acceptance specification is `cypress/e2e/report-service.feature`
(16 expanded cases). Its step definitions are `cypress/e2e/report-service.js`.
Each scenario uses a fresh `ReportServiceSession` from
`server/src/__tests__/support/reportServiceSession.ts` through the Node tasks
in `cypress/support/report-node.cjs`.

## Run from the repository root

Install the existing workspace dependencies and compile the server first.
The tests do not need a development API; keep the normal client on port 3004
if required by the shared Cypress baseUrl check.

```sh
npm run build --prefix server
npx cypress run --browser chrome --spec "cypress/e2e/report-service.feature"
npm test --prefix server -- --runInBand Report.test.ts
```

Expected: 16 scenarios passed. No new dependency is required.
The GUI tests use isolated HTTP fixtures, as described in
[the GUI guide](../client/REPORT_GUI_TESTING.md).

## Scope and isolation

- `Given`: populate actual `StudentSet`, `Classes`, `Class` and `Enrollment` objects. Stored averages and the immutable calculation specification are prepared directly because their independent calculation workflows are not under test here. The same student can be enrolled in distinct classes without duplication in `StudentSet`.
- `When`: `cy.request()` sends GET requests to the real Express application returned by `createApp`. No mock of `Report`, router or error middleware is used. The Node tasks start a temporary listener on an available loopback port.
- `Then`: compare status, JSON content type, scalar values with their actual types, exact student and goal arrays irrespective of order, exact error body, and the timestamp within the request interval. State snapshots compare all stored students, classes, weights and enrollments for the scenarios requiring a read-only operation.
- The repository is `InMemoryOnlyRepository`, so no scenario reads or writes `app-data.json`. The scenario state is reset by the Cypress hooks; the After hook stops the isolated API.
- The Cypress Node tasks load the compiled TypeScript helper only when a report service or E2E scenario starts, keeping server code out of the browser bundle.

`server/src/__tests__/Report.test.ts` exercises model behavior not tied to HTTP: regeneration after evaluation edits/removals, count consistency, stored-average precedence, non-mutation, independent output, serialization and configured goal points. Existing API regression tests remain in `classes.api.test.ts` and the empty-report model test remains in `models.test.ts`.

The client contract uses a string for `generatedAt` (server domain still uses `Date`); optional comparison fields remain optional. The class service continues to use the common HTTP client. Its Jest tests assert JSON response and server error propagation.

The service suite intentionally does not redefine the comparison-specific metrics or settle the open domain questions documented in the feature. It is not a browser-to-server end-to-end suite. For browser-to-server integration, see [the E2E guide](../client/REPORT_E2E_TESTING.md).
