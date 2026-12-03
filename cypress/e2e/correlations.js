import { After, AfterStep, Before, Given, Then, When } from '@badeball/cypress-cucumber-preprocessor';

const API_URL = 'http://localhost:3005/api';
const section = 'section[aria-labelledby="correlation-heading"]';
const results = `${section} article`;

let classPrefix;
let studentSequence;

function addClass(period, grades = {}) {
  const [year, semester] = period.split('.').map(Number);
  const topic = `${classPrefix} ${period}`;
  const id = `${topic}-${year}-${semester}`;

  return cy.request('POST', `${API_URL}/classes`, { topic, year, semester }).then(() => {
    const goals = ['Requirements', 'Design'].filter(goal => grades[goal]);
    if (goals.length === 0) return;

    studentSequence += 1;
    const cpf = String(91000000000 + (Date.now() % 8000000000) + studentSequence);
    return cy.request('POST', `${API_URL}/students`, {
      name: `Correlation fixture ${studentSequence}`,
      cpf,
      email: `correlation-fixture-${studentSequence}@example.com`
    }).then(() =>
      cy.request('POST', `${API_URL}/classes/${encodeURIComponent(id)}/enroll`, {
        studentCPF: cpf
      })
    ).then(() =>
      cy.wrap(goals).each(goal =>
        cy.request('PUT',
          `${API_URL}/classes/${encodeURIComponent(id)}/enrollments/${encodeURIComponent(cpf)}/evaluation`,
          { goal, grade: grades[goal] })
      )
    );
  });
}

function openCorrelationArea() {
  cy.intercept('GET', '**/api/classes').as('loadCorrelationClasses');
  cy.visit('/');
  cy.wait('@loadCorrelationClasses');
  cy.get('[data-testid="classes-tab"]').click();
  cy.get(section).should('be.visible');
}

function selectClasses(periods) {
  return cy.wrap(periods, { log: false }).each(period =>
    cy.get(`${section} button[aria-pressed]`).contains(`${classPrefix} ${period}`).click()
  );
}

function selectVariables(first, second) {
  cy.get(section).contains('label', 'Variável A').find('select').select(first);
  cy.get(section).contains('label', 'Variável B').find('select').select(second);
}

Before({ tags: '@correlacao' }, () => {
  classPrefix = `Cypress Correlations ${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  studentSequence = 0;
  return cy.task('startTestApi');
});

AfterStep({ tags: '@correlacao' }, () => cy.wait(500));

After({ tags: '@correlacao' }, () => cy.task('stopTestApi'));

Given('I am in the correlation area of the professor homepage', () => {
  openCorrelationArea();
});

Given('there are the following classes with evaluation data:', table => {
  return cy.wrap(table.hashes(), { log: false }).each(row =>
    addClass(row.class, row)
  ).then(openCorrelationArea);
});

Given('there are at least two classes available for selection', () => {
  return cy.wrap(['2024.1', '2024.2'], { log: false }).each(period =>
    addClass(period)
  ).then(openCorrelationArea);
});

Given('the class {string} is available for selection', period => {
  return addClass(period).then(openCorrelationArea);
});

Given('only the class {string} is selected', period => selectClasses([period]));

Given('no class is selected', () => {
  cy.get(`${section} button[aria-pressed="true"]`).should('not.exist');
});

Given('the variables {string} and {string} are selected', selectVariables);

Given('the classes {string} and {string} are selected', (first, second) =>
  selectClasses([first, second])
);

Given('the classes {string} and {string} have no evaluations for {string} or {string}', (first, second) => {
  return cy.wrap([first, second], { log: false }).each(period =>
    addClass(period)
  ).then(openCorrelationArea);
});

When('I choose classes {string}, {string} and {string} for comparison', (first, second, third) =>
  selectClasses([first, second, third])
);

When('I choose classes {string} and {string} for comparison', (first, second) =>
  selectClasses([first, second])
);

When('I choose the variables {string} and {string} for comparison', selectVariables);

When('I choose {string} as both comparison variables', variable =>
  selectVariables(variable, variable)
);

When('I select the option responsible for viewing correlation data outputs', () => {
  cy.get(section).contains('button', 'Ver dados de correlação').click();
});

Then('I see one correlation result for {string} and {string}', (first, second) => {
  cy.get(results).should('have.length', 1)
    .and('contain.text', `${first} ↔ ${second}`);
});

Then('the result says that {int} classes were analyzed', count => {
  cy.get(results).should('contain.text', `${count} turmas analisadas`);
});

Then('the result contains the coefficient {string}', coefficient => {
  cy.get(results).should('contain.text', `(${coefficient})`);
});

Then('the result is presented as a natural-language statement', () => {
  cy.get(`${results} p`).should('contain.text', 'Há uma correlação');
});

Then('the system does not allow me to request correlation data', () => {
  cy.get(section).contains('button', 'Ver dados de correlação').should('be.disabled');
});

Then('no correlation result is visible', () => {
  cy.get(results).should('not.exist');
});

Then('I see the message {string}', message => {
  cy.get(`${section} [role="status"]`).should('have.text', message);
});
