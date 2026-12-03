import { After, Before, Given, Then, When } from '@badeball/cypress-cucumber-preprocessor';

let origin;
let response;
let beforeState;
let startedAt;
let finishedAt;

function reply() {
  if (!response) throw new Error('No report request has been sent');
  return response;
}

function object(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Expected a JSON object, received ${JSON.stringify(value)}`);
  }
  return value;
}

function sortedBy(rows, key) {
  if (!Array.isArray(rows)) throw new Error(`Expected a JSON array for ${key}`);
  return rows.map(object).sort((a, b) => String(a[key]).localeCompare(String(b[key])));
}

function numeric(value) {
  if (value === undefined || value.trim() === '' || !Number.isFinite(Number(value))) {
    throw new Error(`Invalid numeric expectation: ${value}`);
  }
  return Number(value);
}

const numericFields = new Set([
  'semester', 'year', 'totalEnrolled', 'studentsAverage', 'approvedCount',
  'inFinalCount', 'approvedFinalCount', 'notApprovedCount', 'evaluatedStudentsCount',
  'failedByGradeCount', 'failedByAbsenceCount'
]);

Before({ tags: '@report-service' }, () => {
  origin = response = beforeState = startedAt = finishedAt = undefined;
  return cy.task('report:start').then(url => { origin = url; });
});

After({ tags: '@report-service' }, () => cy.task('report:stop'));

Given('the report service has class {string} with the following enrollments:', (id, table) =>
  cy.task('report:addClass', { id, rows: table.hashes() }));

Given('the report service has an empty class {string}', id =>
  cy.task('report:addClass', { id, rows: [] }));

Given('the report service has no class {string}', id =>
  cy.task('report:hasClass', id).should('equal', false));

Given('class {string} has these recorded learning goal grades for the report service:', (id, table) =>
  cy.task('report:setGrades', { id, rows: table.hashes() }));

Given('class {string} uses these concept points for the report service:', (id, table) =>
  cy.task('report:setConceptPoints', { id, rows: table.hashes() }));

Given('class {string} uses these goal weights for the report service:', (id, table) =>
  cy.task('report:setGoalWeights', { id, rows: table.hashes() }));

When('I request the report service with GET {string}', route => {
  return cy.task('report:snapshot').then(snapshot => {
    beforeState = snapshot;
    // Use the same Node.js clock as the isolated Express server.
    return cy.task('report:now');
  }).then(time => {
    startedAt = time;
    return cy.request({
      method: 'GET',
      url: `${origin}${route}`,
      headers: { Accept: 'application/json' },
      failOnStatusCode: false,
      followRedirect: false,
      retryOnNetworkFailure: false,
      retryOnStatusCodeFailure: false,
      timeout: 10000
    });
  }).then(result => {
    response = result;
    return cy.task('report:now');
  }).then(time => {
    finishedAt = time;
  });
});

Then('the report response status should be {int}', expectedStatus => {
  expect(reply().status).to.equal(expectedStatus);
  expect(reply().headers['content-type']).to.match(/^application\/json\b/i);
});

Then('the report response should include these fields:', table => {
  const body = object(reply().body);
  for (const { field, value } of table.hashes()) {
    expect(body).to.have.property(field, numericFields.has(field) ? numeric(value) : value);
  }
});

Then('the report response should contain exactly these students:', table => {
  const expected = table.hashes().map(row => ({
    studentId: row.studentId, name: row.name, finalGrade: numeric(row.finalGrade), status: row.status
  }));
  expect(sortedBy(object(reply().body).students, 'studentId')).to.deep.equal(sortedBy(expected, 'studentId'));
});

Then('the report response should contain exactly these goal metrics:', table => {
  const expected = table.hashes().map(row => ({
    goal: row.goal, averageGrade: numeric(row.averageGrade),
    gradeDistribution: { MANA: numeric(row.MANA), MPA: numeric(row.MPA), MA: numeric(row.MA) },
    evaluatedStudents: numeric(row.evaluatedStudents)
  }));
  expect(sortedBy(object(reply().body).evaluationPerformance, 'goal')).to.deep.equal(sortedBy(expected, 'goal'));
});

Then('the report response should contain no performance metrics by goal', () => {
  expect(object(reply().body).evaluationPerformance).to.deep.equal([]);
});

Then('generatedAt in the report response should be an ISO 8601 UTC timestamp within the request interval', () => {
  const timestamp = object(reply().body).generatedAt;
  expect(timestamp).to.be.a('string');
  const parsed = new Date(timestamp);
  expect(Number.isFinite(parsed.getTime())).to.equal(true);
  expect(parsed.toISOString()).to.equal(timestamp);
  expect(parsed.getTime()).to.be.at.least(startedAt);
  expect(parsed.getTime()).to.be.at.most(finishedAt);
});

Then('the report response should be exactly the JSON error {string}', message => {
  expect(reply().body).to.deep.equal({ error: message });
});

Then('the stored classes and enrollments should remain unchanged by the report request', () =>
  cy.task('report:snapshot').then(snapshot => { expect(snapshot).to.equal(beforeState); }));
