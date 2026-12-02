import { Given, When, Then, Before, After, setDefaultTimeout } from '@cucumber/cucumber';
import { Browser, Page, launch } from 'puppeteer';
import expect from 'expect';
import {
  roteiroDe,
  cpfDo,
  garantirAluno,
  matricular,
  responderQuestoes,
  iniciarCenario,
  encerrarCenario
} from './responder-roteiro-helpers';

setDefaultTimeout(30 * 1000);

// Passos que digitam: no cenário visível (slowMo), cada tecla espera, então precisam de mais tempo
const DIGITACAO = { timeout: 120 * 1000 };

const clientUrl = 'http://localhost:3004';

let browser: Browser;
let page: Page;
let alunoAtual: string; // "eu" nos cenários

const BOTOES: Record<string, string> = {
  'Próxima': 'questao-proxima',
  'Anterior': 'questao-anterior',
  'Confirmar envio': 'confirmar-envio'
};

const ESTADOS_DO_MINI_GRAFICO: Record<string, string> = {
  'foi respondida': 'respondida',
  'ainda não foi vista': 'nao_vista',
  'foi vista e não foi respondida': 'vista'
};

const seletor = (testId: string) => `[data-testid="${testId}"]`;

async function textoDe(testId: string): Promise<string> {
  await page.waitForSelector(seletor(testId));
  return page.$eval(seletor(testId), el => el.textContent ?? '');
}

// Entra na área do aluno pela tela de login (CPF e email)
async function entrarComoAluno(): Promise<void> {
  await page.goto(`${clientUrl}/aluno`, { waitUntil: 'networkidle0' });
  await page.waitForSelector(seletor('login-cpf-input'));
  await page.type(seletor('login-cpf-input'), cpfDo(alunoAtual));
  await page.type(seletor('login-email-input'), `${cpfDo(alunoAtual)}@teste.com`);
  await page.click(seletor('login-submit-button'));
  await page.waitForSelector(seletor('roteiros-aluno'));
}


Before({ tags: '@responder-gui' }, async function ({ pickle }) {
  await iniciarCenario();
  const visivel = pickle.tags.some(tag => tag.name === '@responder-gui-visivel');
  browser = await launch({
    headless: !visivel,
    slowMo: visivel ? 250 : 0,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
});

After({ tags: '@responder-gui' }, async function () {
  if (browser) {
    await browser.close();
  }
  await encerrarCenario();
});

// --- Given ---

Given('eu sou o aluno {string} com CPF {string}, matriculado na turma {string}', async function (nome: string, cpf: string, turma: string) {
  alunoAtual = nome;
  await garantirAluno(nome, cpf);
  await matricular(turma, nome);
});

Given('já respondi as questões {int} e {int} do roteiro {string}', async function (q1: number, q2: number, titulo: string) {
  await responderQuestoes(alunoAtual, titulo, [{ numero: q1, tempo: 30 }, { numero: q2, tempo: 30 }]);
});

Given('estou na página {string} do roteiro {string}', DIGITACAO, async function (_pagina: string, titulo: string) {
  await entrarComoAluno();
  await page.click(seletor(`abrir-roteiro-${roteiroDe(titulo).id}`));
  await page.waitForSelector(seletor('responder-roteiro'));
});

// Usado como Given (entra na área do aluno) e como Then (confere que voltou para a lista)
Given('estou na página {string}', DIGITACAO, async function (_pagina: string) {
  if (!(await page.$(seletor('aluno-bar')))) {
    await entrarComoAluno();
  }
  await page.waitForSelector(seletor('roteiros-aluno'));
  expect(await page.$(seletor('responder-roteiro'))).toBeNull();
});

// --- When ---

When('eu informo a resposta {string}', DIGITACAO, async function (resposta: string) {
  await page.click(seletor('resposta-texto'), { clickCount: 3 }); // seleciona o que já estiver escrito
  await page.type(seletor('resposta-texto'), resposta);
});

When('eu seleciono a opção {string}', async function (opcao: string) {
  await page.click(seletor(BOTOES[opcao]));
});

When('eu seleciono a questão {int} no mini gráfico', async function (numero: number) {
  await page.click(seletor(`mini-grafico-questao-${numero}`));
});

When('eu seleciono o roteiro {string}', async function (titulo: string) {
  await page.click(seletor(`abrir-roteiro-${roteiroDe(titulo).id}`));
});

// --- Then ---

Then('vejo a questão {int} como a questão atual', async function (numero: number) {
  await page.waitForFunction(
    (testId, n) => document.querySelector(`[data-testid="${testId}"]`)?.textContent?.startsWith(`Questão ${n} de`),
    {},
    'questao-numero',
    numero
  );
  expect(await page.$eval(seletor(`mini-grafico-questao-${numero}`), el => el.getAttribute('data-estado'))).toBe('atual');
});

Then(
  /^o mini gráfico indica que a questão (\d+) (foi respondida|ainda não foi vista|foi vista e não foi respondida)$/,
  async function (numero: string, descricao: string) {
    const estado = ESTADOS_DO_MINI_GRAFICO[descricao];
    await page.waitForSelector(`${seletor(`mini-grafico-questao-${numero}`)}[data-estado="${estado}"]`);
  }
);

Then(/^(?:ainda estou na|sou levado à) página "Responder Roteiro" do roteiro "([^"]*)"$/, async function (titulo: string) {
  await page.waitForSelector(seletor('responder-roteiro'));
  expect(await page.$eval(`${seletor('responder-roteiro')} h2`, el => el.textContent)).toBe(titulo);
});

Then('não estou na página {string}', async function (_pagina: string) {
  expect(await page.$(seletor('responder-roteiro'))).toBeNull();
});

Then('vejo o roteiro {string} com o status {string}', async function (titulo: string, status: string) {
  const testId = `roteiro-situacao-${roteiroDe(titulo).id}`;
  await page.waitForFunction(
    (sel, texto) => document.querySelector(sel)?.textContent === texto,
    {},
    seletor(testId),
    status
  );
});

Then('eu vejo a mensagem de sucesso {string}', async function (mensagem: string) {
  expect(await textoDe('aluno-sucesso')).toContain(mensagem);
});

Then('eu vejo a mensagem de erro {string}', async function (mensagem: string) {
  expect(await textoDe('aluno-erro')).toContain(mensagem);
});
