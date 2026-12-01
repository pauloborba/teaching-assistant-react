# Teaching Assistant

Full-stack TypeScript example used in the Software and Systems Engineering course
at CIn/UFPE. A professor registers students, opens classes, enrolls students in
them and grades their learning goals.

The system follows the client–server (SaaS) structure discussed in class: a React
client in the browser talks over HTTP/JSON to an Express server that keeps the
data in memory and persists it in a JSON file.

## Requirements

- **Node.js 18.14 or later** (20, 22 and 24 also work) and **npm 9 or later**.
  Check with `node --version` and `npm --version`; get it from
  [nodejs.org](https://nodejs.org).
- **Git**, to clone the repository.
- A **browser** (Chrome or Chromium is also what the GUI tests drive).
- Nothing else: no database and no other service has to be installed.

## Installing

```bash
git clone https://github.com/pauloborba/teaching-assistant-react.git
cd teaching-assistant-react
npm install
```

The root package declares the client and the server as npm
[workspaces](https://docs.npmjs.com/cli/using-npm/workspaces), so this single
command installs the dependencies of both. `./install-deps.sh` does the same.

## Running locally

```bash
npm run dev
```

This starts both parts at once:

| Part   | Address                 | What it is                          |
| ------ | ----------------------- | ----------------------------------- |
| Client | http://localhost:3004   | React interface, opens in a browser |
| Server | http://localhost:3005   | REST API used by the client         |

Open http://localhost:3004 and use the three tabs: **Students** (register, edit
and remove students, filtering by class), **Classes** (create classes and enroll
students) and **Evaluations** (grade each learning goal with MANA, MPA or MA).

To start only one of them, run `npm run server` or `npm run client`. In VS Code,
"Run and Debug" → "Launch Full Stack" starts both with the debugger attached.

The ports and the address the client uses for the API come from `client/.env`
(`PORT`, `REACT_APP_API_URL`) and from the server's `PORT` variable, documented
in `server/.env.example`. Change them there if those ports are taken.

### Where the data is kept

The server keeps the students and classes in memory and writes them to
`server/data/app-data.json` after every change, reloading that file when it
starts. The file in the repository holds example data; delete its content (or
the file) to start empty.

A file written by a version of the project older than this one is still read
in full: the fields that were named in Portuguese
(`especificacaoDoCalculoDaMedia`, `mediaPreFinal`, `mediaPosFinal`,
`reprovadoPorFalta`) are accepted under those names. The conversion only goes
that way, though: once this version saves, the file uses the English names,
and an older version reading it back would not find the classes.

## Running the tests

Install the dependencies from the repository root before running any tests
(`npm install`, as described above). The project uses three complementary test
runners:

| Runner | What it tests | Running application required? |
| ------ | ------------- | ----------------------------- |
| Jest (server, with Supertest) | Domain models, persistence and HTTP API | No |
| Jest (client, with React Testing Library) | React components and services | No |
| Cucumber + Puppeteer | Acceptance scenarios through the real API and browser | Yes |
| Cypress + Gherkin | Browser scenarios, including question and exam creation | Yes (client; API responses may be mocked) |

### 1. Jest: server and client

Run these commands from the **repository root**. No separate development server
is needed.

```bash
npm --prefix server test -- --runInBand
npm --prefix client test -- --watchAll=false --runInBand
```

`--runInBand` runs the suites serially; `--watchAll=false` makes the client
runner exit after one run. You can also use the root `npm test`,
`npm run test:server` and `npm run test:client` scripts.

To run only selected tests for question and exam creation, for example:

```bash
npm --prefix server test -- --runInBand Question.test.ts QuestionBank.test.ts ExamBank.test.ts
npm --prefix server test -- --runInBand questions.api.test.ts exams.api.test.ts questions-exams.contract.test.ts
npm --prefix client test -- --watchAll=false --runInBand CreateExam.test.tsx ExamList.test.tsx
```

### 2. Prepare the acceptance-test environment

**Do not use the ordinary `npm run dev` session to run the Cucumber suite.**
The acceptance scenarios create and modify persisted data. Existing records or
an interrupted previous run can interfere with the expected initial state.
Use the dedicated server entry point (`npm run dev:test`) and a separate data
file instead, and make sure the client and API use the expected ports.

Stop any running development server/client first (`Ctrl+C`). Open three
terminals, each initially at the repository root. Keep terminals 1 and 2
running while executing the tests in terminal 3.

**Terminal 1 — test server (port 3005)**

Windows Command Prompt (CMD):

```cmd
cd server
set "PORT=3005"
set "DATA_FILE=./data/test-data-integration-clean.json"
npm run dev:test
```

PowerShell:

```powershell
cd server
$env:PORT = "3005"
$env:DATA_FILE = "./data/test-data-integration-clean.json"
npm run dev:test
```

Linux/macOS (Bash):

```bash
cd server
PORT=3005 DATA_FILE=./data/test-data-integration-clean.json npm run dev:test
```

Choose a new, unused test filename for a fresh session if the example file
already exists. The path is relative to the `server` directory. This keeps
students, classes and exam submissions separate from the regular application
state. It does **not** isolate the separate question and exam JSON repositories;
back up those files or use a disposable checkout when exercising their real API.

**Terminal 2 — React client (port 3004)**

Windows CMD:

```cmd
cd client
set "PORT=3004"
set "REACT_APP_API_URL=http://localhost:3005"
npm start
```

PowerShell:

```powershell
cd client
$env:PORT = "3004"
$env:REACT_APP_API_URL = "http://localhost:3005"
npm start
```

Linux/macOS (Bash):

```bash
cd client
PORT=3004 REACT_APP_API_URL=http://localhost:3005 npm start
```

Wait until both processes are ready. Confirm that the React application opens
at <http://localhost:3004> and that the API responds at
<http://localhost:3005/api/students>. Do not accept a different client port
without also adapting the test configuration.

### 3. Cucumber: acceptance tests

With terminals 1 and 2 running as above, use **terminal 3**:

```bash
cd client
npm run test:cucumber
```

This runs the configured default Cucumber suite, including API and GUI
scenarios. The validated integration run completed 51 scenarios and 358 steps
successfully. The question and exam creation scenarios automated with Cypress
are run separately (see below).

To check scenario/step matching without executing the scenario steps:

```bash
npm run test:cucumber -- --dry-run
```

If the suite fails, inspect the first failing scenario and its error before
rerunning everything. Check the server/client ports, ensure the API URL is
correct, and restart the test server with a fresh test data filename if needed.
Do not delete the normal application data to make tests pass.

### 4. Cypress: browser tests

Keep the application running as described in section 2. From the `client`
directory (terminal 3), run:

```bash
npx cypress run
```

To execute only the question and exam creation scenarios:

```bash
npx cypress run --spec "cypress/e2e/criarQuestoes*.feature"
npx cypress run --spec "cypress/e2e/criarProvas*.feature"
```

For a visual demonstration in the Cypress runner:

```bash
npx cypress open
```

Select E2E Testing, choose an available browser and select the desired feature
file. The question and exam creation Cypress scenarios use mocked API responses,
so passing these tests verifies the GUI behavior but does not by itself prove
end-to-end integration with the real server. The Jest/Supertest API tests
complement these scenarios.

### 5. Code coverage (Jest)

From the **repository root**, generate the backend report:

```bash
npm --prefix server run test:coverage -- --runInBand
```

For the frontend, use the following command on a single line. It excludes
Cucumber step definitions, test-support files, Jest test files and TypeScript
declaration files from the coverage scope:

```bash
npm --prefix client test -- --coverage --watchAll=false --runInBand --collectCoverageFrom="src/**/*.{ts,tsx}" --collectCoverageFrom="!src/step-definitions/**" --collectCoverageFrom="!src/test-support/**" --collectCoverageFrom="!src/**/*.test.{ts,tsx}" --collectCoverageFrom="!src/**/*.spec.{ts,tsx}" --collectCoverageFrom="!src/**/*.d.ts"
```

The exclusions affect only the coverage calculation, not which tests execute.
The reports show statement, branch, function and line coverage. They measure
code executed by Jest, not combined coverage from Jest, Cypress and Cucumber.

Open the HTML reports under `server/coverage/` and `client/coverage/` (look for
`index.html` or `lcov-report/index.html`, depending on the reporter configuration).
The terminal summary also lists uncovered line numbers.

### 6. Build and regression checks

Before submitting or merging changes, verify both builds from the root:

```bash
npm --prefix server run build
npm --prefix client run build
```

Then run both Jest suites (section 1), prepare the acceptance-test environment
(section 2), and run Cucumber and Cypress separately (sections 3 and 4).
A passing suite and high code coverage are complementary indicators; neither
alone guarantees that every requirement or input combination has been tested.

`client/CUCUMBER_TESTING.md` and `server/JEST_TESTING.md` describe how to write
new tests of each kind. Stop the test server and client with `Ctrl+C` when done.
Do not commit generated coverage reports or temporary test data.

## Deploying for free on Render

[Render](https://render.com) hosts both parts on its free plans, with no credit
card needed to start, which makes it a practical target for course projects. You
need a Render account and your own fork of this repository on GitHub.

**1. The server, as a Web Service.** In the Render dashboard, *New* → *Web
Service*, connect your fork, and set:

| Field           | Value                    |
| --------------- | ------------------------ |
| Root Directory  | `server`                 |
| Runtime         | `Node`                   |
| Build Command   | `npm install && npm run build` |
| Start Command   | `npm start`              |
| Instance Type   | `Free`                   |

Render assigns the port through the `PORT` variable, which the server reads, so
there is nothing else to configure. Once it deploys, note its address, something
like `https://teaching-assistant-server.onrender.com`.

**2. The client, as a Static Site.** *New* → *Static Site*, same repository, and
set:

| Field             | Value                                      |
| ----------------- | ------------------------------------------ |
| Root Directory    | `client`                                   |
| Build Command     | `npm install && npm run build`             |
| Publish Directory | `build`                                    |
| Environment Variable | `REACT_APP_API_URL` = the server address above |

`REACT_APP_API_URL` is read when the client is built, so after changing it you
have to redeploy the static site for the new value to take effect.

**What the free plan costs you.** A free Web Service
[spins down after 15 minutes without traffic](https://render.com/docs/free), and
the next request takes about a minute to wake it up. Each workspace gets 750 free
instance hours per month. More importantly for this project, a free Web Service
has an **ephemeral filesystem**: `server/data/app-data.json` is reset to what was
deployed every time the service restarts, redeploys or spins down, so data
entered through the interface does not survive. That is acceptable for a
demonstration; storing data that must last calls for a database, which is exactly
the change the repository interface in `server/src/persistence` is meant to
absorb.

Students with the [GitHub Student Developer Pack](https://education.github.com/pack)
also have hosting credits from other providers, which avoid the spin-down.

## Project structure

```
teaching-assistant-react/
├── client/                      # React interface (TypeScript)
│   ├── .env                     # ports and address of the API
│   └── src/
│       ├── components/          # one component per part of the interface
│       │   ├── StudentsTab.tsx     ClassFilter.tsx
│       │   ├── StudentForm.tsx     StudentList.tsx
│       │   ├── Classes.tsx         ClassForm.tsx
│       │   ├── ClassList.tsx       EnrollmentModal.tsx
│       │   ├── Evaluations.tsx     ImportGrade.tsx
│       ├── services/            # access to the server API
│       │   ├── apiClient.ts        (URL, JSON and error handling, shared)
│       │   ├── StudentService.ts   ClassService.ts  EnrollmentService.ts
│       ├── types/               # data exchanged with the server
│       ├── features/            # acceptance scenarios (Gherkin)
│       ├── step-definitions/    # how each scenario step is executed
│       └── __tests__/           # component and service tests
├── server/                      # REST API (TypeScript, Express)
│   ├── data/app-data.json       # persisted state
│   └── src/
│       ├── index.ts             # composition root: builds and starts everything
│       ├── app.ts               # builds the application from its dependencies
│       ├── models/              # domain: Student, Class, Enrollment, ...
│       ├── persistence/         # AppStateRepository and its JSON file version
│       ├── routes/              # one router per resource
│       └── __tests__/           # domain, persistence and API tests
└── .vscode/                     # debug and task configurations
```

The server is organized so that the three concerns stay apart: `models` holds the
domain rules and knows nothing about HTTP or files; `routes` translates HTTP
requests into calls on the domain; `persistence` is the only place that knows the
data is kept in a JSON file. `index.ts` is the only module that creates the
concrete instances and connects them, so tests build the same application with
their own dependencies.

## The API

All payloads are JSON. CPFs are accepted formatted or as plain digits, and are
always returned formatted as `000.000.000-00`. A class is identified by
`topic-year-semester` (its `id`).

### Students

| Method   | Path                    | Description                                   |
| -------- | ----------------------- | --------------------------------------------- |
| `GET`    | `/api/students`         | Every registered student                      |
| `POST`   | `/api/students`         | Registers a student (`name`, `cpf`, `email`)  |
| `GET`    | `/api/students/:cpf`    | One student                                   |
| `PUT`    | `/api/students/:cpf`    | Updates `name` and `email`                    |
| `DELETE` | `/api/students/:cpf`    | Removes a student                             |

### Classes

| Method   | Path                          | Description                                     |
| -------- | ----------------------------- | ----------------------------------------------- |
| `GET`    | `/api/classes`                | Every class, with its enrollments               |
| `POST`   | `/api/classes`                | Creates a class (`topic`, `semester`, `year`)   |
| `PUT`    | `/api/classes/:id`            | Updates `topic`, `semester` and `year`          |
| `DELETE` | `/api/classes/:id`            | Removes a class                                 |
| `GET`    | `/api/classes/:id/report`     | Statistics report (not implemented yet)         |
| `POST`   | `/api/classes/gradeImport/:id`| Grade import (not implemented yet, answers 501) |

### Enrollments and evaluations

| Method   | Path                                                  | Description                        |
| -------- | ----------------------------------------------------- | ---------------------------------- |
| `POST`   | `/api/classes/:id/enroll`                             | Enrolls a student (`studentCPF`)   |
| `DELETE` | `/api/classes/:id/enroll/:cpf`                        | Cancels an enrollment              |
| `GET`    | `/api/classes/:id/enrollments`                        | Enrollments of a class             |
| `GET`    | `/api/classes/:id/enrollments/:cpf/evaluation`        | Averages of one student            |
| `PUT`    | `/api/classes/:id/enrollments/:cpf/evaluation`        | Grades a goal (`goal`, `grade`); an empty grade removes the evaluation |

A request that breaks a rule is answered with `400` (or `404` when something is
not found) and a body `{"error": "..."}` explaining it. An unexpected failure is
answered with `500` and `{"error": "Internal server error"}`.

## Contributing

`.github/PULL_REQUEST_TEMPLATE` lists what a pull request should describe and
check. Before opening one: make sure `npm test` passes, keep each commit focused
on one cohesive change, and write commit messages that say precisely what
changed.

## License

ISC
