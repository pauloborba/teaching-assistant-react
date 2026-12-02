# Class performance report GUI tests

The `@report-gui` suite runs `cypress/e2e/report-gui.feature` through the real
React interface using Cypress and the Cucumber preprocessor. Its JavaScript
steps live beside the feature; reusable fixtures and UI assertions live in
`cypress/support/report-gui.js`.

## Run the report suite

From the repository root, start the client in one terminal:

```bash
npm run client
```

In a second terminal:

```bash
npx cypress run --browser chrome --spec "cypress/e2e/report-gui.feature"
```

The suite specifies 20 scenarios/outlines, expanded to 27 independent cases.
The normal run is headless. To watch the interactions:

```bash
npx cypress run --headed --browser chrome --spec "cypress/e2e/report-gui.feature"
```

Cypress prints results in the terminal and normally saves screenshots of failed
headless scenarios under `cypress/screenshots/` (ignored by Git).

## Isolation and scope

The backend is not needed for these particular GUI tests. Each scenario gets
fresh scenario state and in-memory HTTP fixtures, with Cypress test isolation. The browser
receives simulated replies for `GET /api/classes`, `GET /api/students` and the
selected `GET /api/classes/:id/report`. Unexpected application API requests are
rejected and fail the scenario. No data is created, changed or deleted on the
real server by this suite, including when a step fails. The After hook releases
any held responses. Other acceptance suites are unchanged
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
