# Report end-to-end tests

The `@report-e2e` scenarios exercise the real React production build, ClassService,
HTTP transport, Express routes and Report domain model. They complement (not replace)
`@report-gui` (HTTP fixtures) and `@report-service` (Cypress requests to the real API).

## Run from the repository root (Bash/Cygwin)

```sh
npm run build --prefix server
BUILD_PATH=build-report-e2e REACT_APP_API_URL=. npm run build --prefix client
npx cypress run --browser chrome --spec "cypress/e2e/report-e2e.feature"
```

Rebuild the dedicated client build whenever production client source changes.
`REACT_APP_API_URL=.` makes the client request `./api/...` relative to the served
page. This is a test-only build in `client/build-report-e2e`, ignored by Git;
it does not replace the normal build or change `.env` or production sources.
The test starts the real Express app on the fixed loopback origin
`http://127.0.0.1:3006` and serves the static React build from that same origin.
Keep port 3006 free; the stable origin prevents repeated Cypress runner reloads.
A test-only Content-Security-Policy blocks cross-origin fetches, including an
accidentally misconfigured build pointing at the development API.
`cy.intercept` observes report requests without replacing responses. A fresh
in-memory repository is created per scenario; the application never uses the
development server's `app-data.json`. The After hook stops the isolated server
and closes its connections. The shared Cypress configuration also cleans up
at the end of the run.

The feature and steps are `cypress/e2e/report-e2e.feature` and
`cypress/e2e/report-e2e.js`. Node-side tasks are in `cypress/support/report-node.cjs`.

The four cases cover a complete report (including goal metrics, chart, filtering,
and another class with a shared student), a class with unevaluated students, HTTP
400 error recovery and a genuine zero grade, and refreshing statistics after an
evaluation is changed through the existing evaluation GUI. Academic expectations
are concrete Gherkin data rather than values derived from `Report.generate()`.
Only the displayed timestamp is compared against the actual response, to test
serialization/formatting. Cypress normally saves screenshots of failed headless scenarios under
`cypress/screenshots/`.

Expected: 4 scenarios passed. For a visible browser:

```sh
npx cypress run --headed --browser chrome --spec "cypress/e2e/report-e2e.feature"
```

The tests use neither the normal client nor the development API for the actual
E2E interactions. Keep the normal client running on port 3004 if required by
the shared Cypress baseUrl check. Do not publish the dedicated build as a
production artifact. A missing build or wrong API URL should be resolved by
rebuilding, not by starting the development API.

For troubleshooting, prefix the Cypress command with `REPORT_E2E_TRACE=1`
to enable the optional Node-side trace.

## Final regression sequence

```sh
npm test --prefix server -- --runInBand
npm test --prefix client -- --watchAll=false --runInBand
npm run build --prefix server
BUILD_PATH=build-report-e2e REACT_APP_API_URL=. npm run build --prefix client
# In another terminal: npm run client
npx cypress run --browser chrome --spec "cypress/e2e/report-*.feature"
```

The suite does not redefine the shared comparison metrics, change the academic
rules for partial evaluations, or test persistence across process restarts. The
comparison code is present in this integrated snapshot; run its regression tests
separately. Decisions regarding absence-only records, rounding and
partial evaluation remain documented in the service feature. The tests reflect
these agreed/provisional contracts, not a new academic policy.
