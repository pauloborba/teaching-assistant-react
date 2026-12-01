import { After, Before, Given, Then, When } from '@badeball/cypress-cucumber-preprocessor';

const API_URL = 'http://localhost:3005/api';
const API_ORIGIN = 'http://localhost:3005';

let response;
let responseBody;
let studentCount;

function createClass(classId) {
  const match = /^(.*)-(\d{4})-(\d+)$/.exec(classId);
  if (!match) throw new Error(`Invalid test class ID: ${classId}`);
  const [, topic, year, semester] = match;
  return cy.request('POST', `${API_URL}/classes`, {
    topic,
    year: Number(year),
    semester: Number(semester)
  }).then(({ body }) => {
    expect(body.id).to.equal(classId);
  });
}

Before({ tags: '@correlation-api' }, () => {
  studentCount = 0;
  response = undefined;
  responseBody = undefined;
  return cy.task('startTestApi');
});

After({ tags: '@correlation-api' }, () => cy.task('stopTestApi'));

Given('the correlation API is available', () => {
  cy.request(`${API_URL}/classes`).its('status').should('equal', 200);
});

Given('the class {string} exists', classId => createClass(classId));

Given('the class {string} has enrolled students with:', (classId, table) => {
  return createClass(classId).then(() =>
    cy.wrap(table.hashes(), { log: false }).each(({ student, ...grades }) => {
      studentCount += 1;
      const cpf = String(91000000000 + (Date.now() % 8000000000) + studentCount);
      const classPath = `${API_URL}/classes/${encodeURIComponent(classId)}`;

      return cy.request('POST', `${API_URL}/students`, {
        name: student,
        cpf,
        email: `correlation-api-${studentCount}@example.com`
      }).then(() =>
        cy.request('POST', `${classPath}/enroll`, { studentCPF: cpf })
      ).then(() =>
        cy.wrap(Object.entries(grades), { log: false }).each(([goal, grade]) =>
          cy.request('PUT',
            `${classPath}/enrollments/${encodeURIComponent(cpf)}/evaluation`,
            { goal, grade })
        )
      );
    })
  );
});

When('I POST {string} with:', (path, body) => {
  return cy.request({
    method: 'POST',
    url: `${API_ORIGIN}${path}`,
    body: JSON.parse(body),
    failOnStatusCode: false
  }).then(result => {
    response = result;
    responseBody = result.body;
  });
});

Then('the response status is {int}', status => {
  expect(response.status).to.equal(status);
});

Then('the response error is {string}', error => {
  expect(responseBody).to.have.property('error', error);
});

Then('the response body is an empty JSON array', () => {
  expect(responseBody).to.deep.equal([]);
});

Then(
  'the response contains one correlation result with {int} data points, coefficient {float} and interpretation {string}',
  (dataPoints, value, interpretation) => {
    expect(responseBody).to.have.length(1);
    expect(responseBody[0]).to.deep.include({
      firstVariable: 'Requirements',
      firstVariableLabel: 'Requirements',
      secondVariable: 'Design',
      secondVariableLabel: 'Design',
      dataPoints,
      interpretation
    });
    expect(responseBody[0].value).to.be.closeTo(value, 1e-8);
  }
);
