# Testing and reproducibility

## Validated baseline

Windows/Cygwin, Node.js 26.12.1, npm 11.20.0, Chrome 158.0.8127.107,
Cypress 16.3.0, Puppeteer 24.43.1 (external Chrome). A clean workspace
installation, all three builds, and 341 tests passed in successive runs during
configuration validation. This is not a claim of cross-platform compatibility.
The Cucumber CLI warns that this Node version has not been officially tested.

Install only from the root (`npm ci`). Keep the single root lockfile committed;
`ta-gui` is a separate Angular starter and is outside this regression.
Use Bash/Cygwin for the environment assignments below. Do not run `npm update`
or `npm audit fix --force` merely to silence warnings.

If Puppeteer fails to download/extract Chrome or its cache contains incomplete
files, use an installed Chrome. On Windows/Cygwin, for example:

```bash
PUPPETEER_SKIP_DOWNLOAD=true npm ci
export PUPPETEER_EXECUTABLE_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe"
```

The download-skip route was also validated in the final React/Express checkout:
`npm ci`, all three builds and all 341 tests passed with an installed Chrome.
The external browser was verified by launching Puppeteer and by passing both
standalone Cucumber cases.
Alternatively, set `PUPPETEER_CACHE_DIR` to a fresh cache directory. Never delete
another working checkout's dependencies or browser cache to diagnose an error.

The maintained acceptance specs are under `cypress/e2e/`. Only the two
standalone student-management scenarios remain in `client/src/features/`,
with their TypeScript steps under `client/src/step-definitions/`.
Comparison and correlation are run through Cypress, not standalone Cucumber
profiles.

## 1. Install and compile

From the repository root:

```bash
node -v
npm -v
npm ci
npm ls --all
node node_modules/cypress/bin/cypress verify
npm run build --prefix server
npm run build --prefix client
BUILD_PATH=build-report-e2e REACT_APP_API_URL=. npm run build --prefix client
```

The dedicated build uses same-origin HTTP and does not replace `client/build`.
Rebuild it after changes to production client code. Port 3006 must be free.

## 2. Jest (232 cases)

```bash
npm test --prefix server -- --runInBand
npm test --prefix client -- --watchAll=false --runInBand
```

Expected: 143 server tests in 11 suites, 89 client tests in 12 suites.
Four server tests integrate spreadsheet import, reports, comparison and
correlation through the real Express application and in-memory fixtures.

## 3. Cypress: report and group integration (48 cases)

In a separate terminal, from the root:

```bash
PORT=3004 BROWSER=none REACT_APP_API_URL=http://localhost:3005 npm run client
```

Keep this client running for all Cypress specs, even API-only specs: Cypress
checks `http://localhost:3004` before running. In the test terminal:

```bash
curl -I http://localhost:3004
npm run test:report
npm run test:group:integration
```

Report GUI uses controlled HTTP fixtures; service tests use real Express on
ephemeral ports; report E2E and group integration use the dedicated React build
and real API on `127.0.0.1:3006`. No manual API on 3005 is needed here.
The group scenario imports nine students across three classes (CSV and XLSX),
records 54 evaluations, modifies six Design evaluations, and checks all report
views, filters, comparison, correlation (+1 to -1) and enrollment integrity.

To watch the group scenario: `npm run test:group:integration -- --headed`.
For video add `--config video=true`. Generated reports/screenshots/videos are
not source artifacts.

## 4. Comparison, import and standalone Cucumber (40 cases)

Keep the client on 3004. Start a disposable API in another terminal, from the
repository root (Windows/Cygwin):

```bash
SERVER_ENTRY="$(cygpath -w "$PWD/server/dist/index.js")"
TEST_DIR="$(mktemp -d)"
mkdir -p "$TEST_DIR/data"
printf '%s\n' '{"students":[],"classes":[]}' > "$TEST_DIR/data/app-data.json"
(cd "$TEST_DIR" && PORT=3005 node "$SERVER_ENTRY")
```

On Bash outside Cygwin, replace the first line with
`SERVER_ENTRY="$PWD/server/dist/index.js"`. Use a free port 3005; never point
these suites at real student records. From the test terminal:

```bash
curl http://localhost:3005/api/classes
curl http://localhost:3005/api/students
node node_modules/cypress/bin/cypress run --browser chrome --spec "cypress/e2e/comparison.feature"
node node_modules/cypress/bin/cypress run --browser chrome --spec "cypress/e2e/sheetImport.feature"
PUPPETEER_EXECUTABLE_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" GUI_HEADLESS=1 npm run test:cucumber --workspace client
```

Both initial API requests should return `[]`. Expected: 22 comparison, 16 import,
2 standalone Cucumber scenarios (14 steps). The standalone Cucumber script uses
its workspace-local CLI rather than a hard-coded path in the root node_modules.

## 5. Correlation (21 cases)

Stop the manual API (Ctrl+C); keep the client on 3004. Correlation uses its own
isolated server on 3005, so a manual server would cause a port conflict.

```bash
npm run test:correlation-api -- --browser chrome
npm run test:correlation:gui -- --browser chrome
```

Expected: 9 API and 12 GUI cases. The `test:correlation` alias selects all three
correlation specifications. After testing, stop the development client and any
remaining disposable API.

## Regression summary

| Suite | Cases |
| --- | ---: |
| Server Jest | 143 |
| Client Jest | 89 |
| Report GUI / service / E2E | 27 / 16 / 4 |
| Group integration | 1 |
| Comparison | 22 |
| Spreadsheet import | 16 |
| Correlation API / GUI | 9 / 12 |
| Standalone student Cucumber | 2 |
| **Total** | **341** |

The total counts Jest tests and expanded acceptance scenarios, not assertions or
individual Gherkin steps. `npm test` alone runs only Jest; it is not the entire
regression. This baseline does not establish complete test coverage or a security
audit. Deprecated dependencies and unresolved academic policy questions remain
maintenance items. Do not change shared academic rules just to make a test pass.

## Running tests on Windows (PowerShell)

Run all commands from the repository root.

### 1. Install dependencies

```powershell
$env:PUPPETEER_SKIP_DOWNLOAD = "true"
$env:PUPPETEER_EXECUTABLE_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"

npm.cmd ci --include=dev --bin-links=true
```

Make sure installation finishes successfully before continuing.

### 2. Build the application

```powershell
npm.cmd run build --workspace server
npm.cmd run build --workspace client

$env:BUILD_PATH = "build-report-e2e"
$env:REACT_APP_API_URL = "."

npm.cmd run build --workspace client

Remove-Item Env:BUILD_PATH
Remove-Item Env:REACT_APP_API_URL
```

### 3. Run Jest tests

```powershell
npm.cmd test --workspace server -- --runInBand
npm.cmd test --workspace client -- --watchAll=false --runInBand
```

### 4. Start the frontend

In a separate terminal:

```powershell
$env:PORT = "3004"
$env:BROWSER = "none"
$env:REACT_APP_API_URL = "http://localhost:3005"

npm.cmd run client
```

Keep this terminal running during the Cypress tests.

### 5. Run report and group integration tests

```powershell
npm.cmd run test:report
npm.cmd run test:group:integration
```

### 6. Run correlation tests

```powershell
npm.cmd run test:correlation-api -- --browser chrome
npm.cmd run test:correlation:gui -- --browser chrome
```

### 7. Start a temporary backend

In another terminal, from the repository root:

```powershell
$serverEntry = (Resolve-Path ".\server\dist\index.js").Path
$testDir = Join-Path $env:TEMP ("ta-tests-" + [guid]::NewGuid())

New-Item -ItemType Directory -Path "$testDir\data" -Force

'{"students":[],"classes":[]}' | Set-Content "$testDir\data\app-data.json" -Encoding ASCII

$env:PORT = "3005"

Set-Location $testDir
node $serverEntry
```

### 8. Run comparison and spreadsheet import tests

```powershell
npx.cmd cypress run --browser chrome --spec "cypress/e2e/comparison.feature"
npx.cmd cypress run --browser chrome --spec "cypress/e2e/sheetImport.feature"
```

### 9. Run Cucumber tests

```powershell
$env:PUPPETEER_EXECUTABLE_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$env:GUI_HEADLESS = "1"

npm.cmd run test:cucumber --workspace client
```

### Running Cypress visually

```powershell
npx.cmd cypress open
```

Alternatively, add `--headed` to the Cypress run command.

### Expected results

| Suite | Tests |
| --- | ---: |
| Server Jest | 143 |
| Client Jest | 89 |
| Report | 47 |
| Group integration | 1 |
| Comparison | 22 |
| Spreadsheet import | 16 |
| Correlation | 21 |
| Cucumber | 2 |
| **Total** | **341** |

Stop all running servers with Ctrl+C after testing.
