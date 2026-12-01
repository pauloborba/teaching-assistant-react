# Report end-to-end tests

The `@report-e2e` scenarios exercise the real React production build, ClassService,
HTTP transport, Express routes and Report domain model. They complement (not replace)
`@report-gui` (HTTP fixtures) and `@report-service` (Supertest with the real API).

## Run from the repository root (Bash/Cygwin)

```sh
npm run build --prefix server
BUILD_PATH=build-report-e2e REACT_APP_API_URL=. npm run build --prefix client
npm run test:cucumber --prefix client -- --profile report --tags "@report-e2e" --dry-run
npm run test:cucumber --prefix client -- --profile report --tags "@report-e2e"
```

Rebuild the dedicated client build whenever production client source changes.
`REACT_APP_API_URL=.` makes the client request `./api/...` relative to the served
page. This is a test-only build in `client/build-report-e2e`, ignored by Git;
it does not replace the normal build or change `.env` or production sources.
The test starts the real Express app on a fresh ephemeral loopback port per
scenario and serves the static React build from that same origin. A test-only
Content-Security-Policy blocks cross-origin fetches, including an accidentally
misconfigured build pointing at the development API. No Puppeteer request
interception or response stubs are used. A fresh browser and in-memory repository
are created per scenario. The application does not use the development server's
`app-data.json`. Both browser and HTTP server are closed in the After hook.

The four cases cover a complete report (including goal metrics, chart, filtering,
and another class with a shared student), a class with unevaluated students, HTTP
400 error recovery and a genuine zero grade, and refreshing statistics after an
evaluation is changed through the existing evaluation GUI. Academic expectations
are concrete Gherkin data rather than values derived from `Report.generate()`.
Only the displayed timestamp is compared against the actual response, to test
serialization/formatting. Screenshots are attached on browser failure when possible.

Expected: 4 scenarios passed. For a visible browser, prefix the command with
`REPORT_HEADLESS=false`; set `CHROME_PATH` if necessary. The regular client and
server need not be running. Do not publish the dedicated build as a production
artifact. A test failure due to a missing build or a wrong API URL should be
resolved by rebuilding, not by starting the real development API.

## Final regression sequence

```sh
npm test --prefix server -- --runInBand
npm test --prefix client -- --watchAll=false --runInBand
npm run build --prefix client
npm run test:cucumber --prefix client -- --profile report --tags "@report-service"
# With the normal development client running (npm run client in another shell):
npm run test:cucumber --prefix client -- --profile report --tags "@report-gui"
```

The Cucumber reports are under `client/reports/` and each invocation overwrites
the default report files. To produce a combined report, run all three report tags
with the normal client running and the dedicated E2E build present:

```sh
npm run test:cucumber --prefix client -- --profile report --tags "@report-gui or @report-service or @report-e2e"
```

The suite does not redefine the shared comparison metrics, change the academic
rules for partial evaluations, or test persistence across process restarts. The
comparison code is present in this integrated snapshot; run its regression tests
separately. The existing comparison metric semantics have not been changed. Decisions regarding absence-only records, rounding and
partial evaluation remain documented in the service feature. The tests reflect
these agreed/provisional contracts, not a new academic policy.
