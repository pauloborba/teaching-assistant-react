# Class performance report GUI tests

The `@report-gui` suite runs the scenarios in
`src/features/performance-report.feature` through the actual React interface
in Chrome/Chromium using Cucumber and Puppeteer.

## Run the report suite

From the repository root, start the client in one terminal:

```bash
npm run client
```

In a second terminal:

```bash
npm run test:cucumber --prefix client -- --profile report --tags "@report-gui" --dry-run
npm run test:cucumber --prefix client -- --profile report --tags "@report-gui"
```

The suite specifies 20 scenarios/outlines, expanded to 27 independent cases.
The dry run checks step binding but does not open a browser or prove that the
scenarios pass. The normal run exercises the GUI. The project Cucumber config
writes `client/reports/cucumber_report.html` and `cucumber_report.json`; failed
report scenarios also attempt to attach a screenshot to the reports.

By default the browser is headless. To watch the interactions:

```bash
REPORT_HEADLESS=false npm run test:cucumber --prefix client -- --profile report --tags "@report-gui"
```

Set `CHROME_PATH` to an installed Chrome/Chromium executable if needed; without
it, the existing Windows Chrome installation is used if found, or Puppeteer's
managed browser otherwise. `REPORT_GUI_URL` defaults to `http://localhost:3004`;
`REPORT_API_URL` defaults to `http://localhost:3005` and must match the API origin
configured in the running client. Do not change the team's Cucumber or npm
configuration merely to run the report suite.

## Isolation and scope

The backend is not needed for these particular GUI tests. Each scenario gets
its own browser, Cucumber World state and in-memory HTTP fixtures. The browser
receives simulated replies for `GET /api/classes`, `GET /api/students` and the
selected `GET /api/classes/:id/report`. Unexpected application API requests are
rejected and fail the scenario. No data is created, changed or deleted on the
real server by this suite, including when a step fails. The After hook releases
any held responses and closes the browser. Other Cucumber suites are unchanged
and may still require a running server and a disposable test environment.

- `Given` establishes the simulated report and the GUI preconditions.
- `When` uses normal browser interactions, or releases a held response for the
  loading scenario.
- `Then` observes the rendered UI and compares it with the concrete Gherkin
  expectations, not with the simulated response used to prepare it.

The steps also check visible chart labels, bar heights relative to the vertical
axis, pie slice angles/continuity, zero-size categories and the legend. These
geometry checks intentionally depend on the current SVG representation.

These tests establish evidence about **GUI behavior with controlled HTTP
responses**, not about the server's academic rules or persistence. Real
service-acceptance tests and a separate end-to-end suite without the stubs are
available in [the service guide](../server/REPORT_SERVICE_TESTING.md) and
[the E2E guide](REPORT_E2E_TESTING.md). Do not remove the report fixtures just to
make this GUI suite depend on live academic data.

The existing report Jest tests remain complementary and can be run with:

```bash
npm test --prefix client -- --watchAll=false --runInBand Report
```
