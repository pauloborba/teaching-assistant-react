import { Before, Given, When, Then } from '@badeball/cypress-cucumber-preprocessor';
import { makeReportGuiSession, parseClassName, reportButton, expectRows, MODAL, STATUS_TABLE, STUDENT_TABLE, STUDENT_ROWS } from '../support/report-gui';

let session;
Before({ tags: '@report-gui' }, () => {
  session = makeReportGuiSession();
  session.intercept();
});

Given('the class {string} has the following students and academic statuses:', (name, table) => {
  session.addReport(name, table.hashes());
});
Given('the class {string} has no student grades recorded in the system', name => {
  session.addUngradedClass(name);
});
Given('I am at the {string} page', name => {
  cy.visit('/');
  cy.get(`[data-testid="${name.toLowerCase()}-tab"]`).should('be.visible').click();
  if (name === 'Classes') cy.get('.classes-container').should('be.visible');
});
When('I view the performance report for class {string}', name => {
  cy.get(reportButton(name)).should('be.visible').click();
});
Then('I should see the performance report for class {string}', name => {
  const { topic, year, semester } = parseClassName(name);
  cy.get(`${MODAL} .report-summary`).should('be.visible');
  cy.get(`${MODAL} h3`).should('have.text', `Report of ${topic} (${year}.${semester})`);
});
Then('the report should display the students by status:', table => {
  cy.get(STATUS_TABLE).should('be.visible');
  expectRows(`${STATUS_TABLE} tbody tr`, table.hashes().map(row => [row.status, row.students, row.percentage]));
});
Then('the report should list the students with their final grades and statuses:', table => {
  cy.get(STUDENT_TABLE).should('be.visible');
  expectRows(STUDENT_ROWS, table.hashes().map(row => [row.student, row['final grade'], row.status]));
});
Then('I should see the error message {string}', message => {
  cy.get('[data-testid="error-message"]').should('be.visible').and('contain.text', message);
});
Then('I do not see the performance report for class {string}', name => {
  const { topic, year, semester } = parseClassName(name);
  cy.get(MODAL).should('not.exist');
  cy.get('body').should('not.contain.text', `Report of ${topic} (${year}.${semester})`);
});
