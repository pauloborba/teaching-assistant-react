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

Open http://localhost:3004 and use the five tabs: **Students** (register, edit
and remove students, filtering by class), **Classes** (create classes and enroll
students), **Evaluations** (grade each learning goal with MANA, MPA or MA, and
see below each student the self-assessment they submitted), **My
self-assessment** (a student submits the grades they give themselves: at any
time while the professor has not requested the self-assessment, and up to, and
including, the deadline once it is requested) and **Self-assessment requests**
(the professor requests the self-assessment of a class with a deadline, reminds
by email the students who have not completed it, and follows who has, filtering
the students by status). A student is **Completed** with a grade for each of the
six goals; otherwise **Pending** while the self-assessment can still be
submitted, and **Not submitted** once the deadline of the request has passed
(the deadline day itself is still Pending; a class without a request has no
deadline, so its students are never Not submitted).

Above the table of grades, **Evaluations** shows the discrepancies of the class:
the students with a goal whose self-assessment grade differs too much from the
professor's grade, which goals those are, and the threshold that decides it,
which can be changed there. They are updated as the professor changes the grades.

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

```bash
npm test              # server tests and client tests
npm run test:server   # server only: domain classes, persistence and API (Jest)
npm run test:client   # client only: components and services (Jest + Testing Library)
```

Coverage report for the server: `npm run test:coverage --prefix server`, then
open `server/coverage/index.html`.

The acceptance tests are separate, because they exercise the running system
through its interface and through its API with Cucumber and Puppeteer. Start the
application in acceptance test mode first, and then, in another terminal:

```bash
npm run dev:acceptance # terminal 1: client and server, in acceptance test mode
npm run test:cucumber  # terminal 2: the acceptance tests
```

In acceptance test mode the server keeps its data in
`server/data/acceptance-data.json` (never in `app-data.json`), and exposes
`PUT /api/test/clock`, which the scenarios use to fix the date the server takes
as today. Set `HEADLESS=true` to run the GUI scenarios without showing the
browser. The scenarios expect the server at `http://localhost:3005` and the
client at `http://localhost:3004`; if those ports are taken, start them
elsewhere and set `SERVER_URL` and `CLIENT_URL` (and `REACT_APP_API_URL` for the
client) to where they are.

`client/CUCUMBER_TESTING.md` and `server/JEST_TESTING.md` describe how to write
new tests of each kind.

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
│       │   ├── SelfAssessment.tsx  DiscrepancyPanel.tsx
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

### Discrepancies

The *divergence* of a goal that has both a self-assessment grade and a professor
grade is the number of levels between the two grades (MANA < MPA < MA). A goal is
*discrepant* when its divergence is greater than the discrepancy threshold of the
class (an integer from 0 to 1, which is 1 until the professor changes it), and a
student is *discrepant* when at least one goal is: the divergences of different
goals are not added up. The discrepancy of a student is its number of discrepant
goals, and the response lists them (`discrepantGoals`, each with its
`divergence`). Students with no goal graded by both are reported apart, with what
is missing, and do not count in the percentage.

A data file with a threshold the class does not accept (e.g. 2, which was valid
in earlier versions) is still loaded: the class gets the default threshold and
the error is written to the console.

| Method   | Path                                   | Description                                                                 |
| -------- | -------------------------------------- | --------------------------------------------------------------------------- |
| `GET`    | `/api/classes/:id/discrepancies`       | Students with their discrepancy and discrepant goals (most discrepant goals first), those whose discrepancy could not be computed, and the percentage of discrepant students. Changes nothing |
| `PUT`    | `/api/classes/:id/discrepancy-threshold` | Changes the threshold (`threshold`, an integer from 0 to 1)               |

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
