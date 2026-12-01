import { After, AfterStep, Before, Given, Then, When } from '@badeball/cypress-cucumber-preprocessor';

const API_URL = 'http://localhost:3005/api';
const section = 'section[aria-labelledby="correlation-heading"]';
const result = `${section} article`;

let classPrefix;
let studentSequence;

function nextCPF() {
  studentSequence += 1;
  return String(91000000000 + (Date.now() % 8000000000) + studentSequence);
}

function addClass(period, grades = {}) {
  const [year, semester] = period.split('.').map(Number);
  const topic = `${classPrefix} ${period}`;
  const id = `${topic}-${year}-${semester}`;

  return cy.request('POST', `${API_URL}/classes`, { topic, year, semester }).then(() => {
    const evaluations = ['Requirements', 'Design'].filter(goal => grades[goal]);
    if (evaluations.length === 0) return;

    const cpf = nextCPF();
    return cy.request('POST', `${API_URL}/students`, {
      name: `Correlation GUI student ${studentSequence}`,
      cpf,
      email: `correlation-gui-${studentSequence}@example.com`
    }).then(() =>
      cy.request('POST', `${API_URL}/classes/${encodeURIComponent(id)}/enroll`, {
        studentCPF: cpf
      })
    ).then(() =>
      cy.wrap(evaluations).each(goal =>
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

Before({ tags: '@correlacao' }, () => {
  classPrefix = `Cypress Correlation ${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  studentSequence = 0;
  return cy.task('startTestApi');
});

AfterStep({ tags: '@correlacao' }, () => cy.wait(500));

After({ tags: '@correlacao' }, () => cy.task('stopTestApi'));

Given('que existem turmas com os conceitos abaixo:', table => {
  return cy.wrap(table.hashes(), { log: false }).each(row =>
    addClass(row.turma, row)
  ).then(openCorrelationArea);
});

Given('que existem turmas sem avaliações', () => {
  return cy.wrap(['2024.1', '2024.2'], { log: false }).each(period =>
    addClass(period)
  ).then(openCorrelationArea);
});

When('seleciono as turmas {string}', periods => {
  return cy.wrap(periods.split(', '), { log: false }).each(period =>
    cy.get(`${section} button[aria-pressed]`).contains(`${classPrefix} ${period}`).click()
  );
});

When('escolho {string} e {string} como variáveis', (first, second) => {
  cy.get(section).contains('label', 'Variável A').find('select').select(first);
  cy.get(section).contains('label', 'Variável B').find('select').select(second);
});

When('peço os dados de correlação', () => {
  cy.get(section).contains('button', 'Ver dados de correlação').click();
});

Then('vejo uma correlação com coeficiente {string} e {string}', (coefficient, count) => {
  cy.get(result).should('have.length', 1)
    .and('contain.text', 'Requirements ↔ Design')
    .and('contain.text', count)
    .and('contain.text', `(${coefficient})`);
});

Then('a frase do resultado contém {string}', interpretation => {
  cy.get(`${result} p`).should('contain.text',
    `Há uma correlação ${interpretation} entre requirements e design`);
});

Then('o botão de correlação fica desabilitado e não há resultado', () => {
  cy.get(result).should('not.exist');
  cy.get(section).contains('button', 'Ver dados de correlação').should('be.disabled');
});

Then('vejo o aviso de dados insuficientes e não há resultado', () => {
  cy.get(`${section} [role="status"]`)
    .should('have.text', 'Não há dados suficientes para construir correlações com as seleções atuais.');
  cy.get(result).should('not.exist');
});
