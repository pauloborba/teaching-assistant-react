import { Given, When, Then, Before, After, setDefaultTimeout } from '@cucumber/cucumber';
import { Browser, Page, launch } from 'puppeteer';
import expect from 'expect';

setDefaultTimeout(60 * 1000);

const baseUrl = 'http://localhost:3004';
const serverUrl = 'http://localhost:3005';

// Turma própria dos testes para não poluir turmas reais. ID: "<topic>-<year>-<semester>"
const TURMA = { topic: 'Alocacao-Teste', semester: 1, year: 2026 };
const CLASS_ID = `${TURMA.topic}-${TURMA.year}-${TURMA.semester}`;
const CLASS_URL = `/api/classes/${encodeURIComponent(CLASS_ID)}`;

let browser: Browser;
let page: Page;

let telaDesatualizada = true;
let acaoExecutada = false;
let alunosCriados = new Set<string>();
let statusOriginaisMonitores = new Map<string, string>();

// ---------------------------------------------------------------------------
// API (apenas para preparar e limpar o estado de teste)
// ---------------------------------------------------------------------------

async function api(method: string, path: string, body?: unknown): Promise<{ status: number; data: any }> {
  const res = await fetch(`${serverUrl}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const texto = await res.text();
  let data: any = null;
  try {
    data = texto ? JSON.parse(texto) : null;
  } catch {
    data = texto;
  }
  return { status: res.status, data };
}

async function apiOk(method: string, path: string, body?: unknown): Promise<any> {
  const r = await api(method, path, body);
  if (r.status >= 400) {
    throw new Error(`${method} ${path} falhou (${r.status}): ${JSON.stringify(r.data)}`);
  }
  return r.data;
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function cpfDoAluno(nome: string): string {
  let h = 7;
  for (const ch of nome) h = (h * 31 + ch.charCodeAt(0)) % 1000000000;
  return '99' + String(h).padStart(9, '0');
}

function emailDe(nome: string): string {
  return `${semAcento(nome).toLowerCase().replace(/[^a-z0-9]/g, '')}@teste.cin.ufpe.br`;
}

async function listarMonitores(): Promise<any[]> {
  return apiOk('GET', '/api/monitores');
}

function acharMonitor(lista: any[], nome: string): any | undefined {
  return lista.find((m) => m.name === nome || m.name.startsWith(`${nome} `));
}

async function definirStatusMonitor(nome: string, status: string): Promise<string> {
  const existente = acharMonitor(await listarMonitores(), nome);
  if (!existente) {
    const slug = semAcento(nome).toLowerCase().replace(/[^a-z0-9]/g, '');
    const criado = await apiOk('POST', '/api/monitores', {
      id: `teste-${slug}`,
      name: nome,
      email: `${slug}@teste.cin.ufpe.br`,
      status,
    });
    return criado.id;
  }
  if (existente.status !== status) {
    await apiOk('PATCH', `/api/monitores/${encodeURIComponent(existente.id)}/status`, { status });
  }
  telaDesatualizada = true;
  return existente.id;
}

async function definirUnicoMonitorComStatus(nome: string, status: string): Promise<void> {
  const oposto = status === 'Disponível' ? 'Indisponível' : 'Disponível';
  const alvoId = await definirStatusMonitor(nome, status);
  for (const m of await listarMonitores()) {
    if (m.id !== alvoId && m.status !== oposto) {
      await apiOk('PATCH', `/api/monitores/${encodeURIComponent(m.id)}/status`, { status: oposto });
    }
  }
  telaDesatualizada = true;
}

async function criarAluno(nome: string): Promise<void> {
  if (alunosCriados.has(nome)) return;
  const cpf = cpfDoAluno(nome);
  await apiOk('POST', '/api/students', { name: nome, cpf, email: emailDe(nome) });
  await apiOk('POST', `${CLASS_URL}/enroll`, { studentCPF: cpf });
  alunosCriados.add(nome);
  telaDesatualizada = true;
}

async function alocarPelaApi(nomeAluno: string, nomeMonitor: string): Promise<void> {
  await criarAluno(nomeAluno);
  const monitor = acharMonitor(await listarMonitores(), nomeMonitor);
  if (!monitor) throw new Error(`Monitor "${nomeMonitor}" não existe no servidor`);
  await apiOk('POST', `${CLASS_URL}/alocacoes/manual`, {
    studentCPF: cpfDoAluno(nomeAluno),
    monitorId: monitor.id,
  });
  telaDesatualizada = true;
}

async function garantirSemAlunos(nomesMonitores: string[]): Promise<void> {
  const { alocacoes } = await apiOk('GET', `${CLASS_URL}/alocacoes`);
  for (const nome of nomesMonitores) {
    const doMonitor = (alocacoes as any[]).filter(
      (a) => a.monitor?.name === nome || a.monitor?.name?.startsWith(`${nome} `)
    );
    expect(doMonitor).toHaveLength(0);
  }
}

async function limparDadosDeTeste(): Promise<void> {
  const turma = await api('GET', `${CLASS_URL}/alocacoes`);
  if (turma.status !== 200) return;
  for (const item of turma.data?.alunosStatus ?? []) {
    const cpf = String(item.student?.cpf ?? '').replace(/\D/g, '');
    if (!cpf) continue;
    await api('DELETE', `${CLASS_URL}/alocacoes/${cpf}`);
    await api('DELETE', `/api/students/${cpf}`);
  }
  await api('DELETE', CLASS_URL);
}

async function restaurarMonitores(): Promise<void> {
  const entries = Array.from(statusOriginaisMonitores.entries());
  for (let i = 0; i < entries.length; i++) {
    const [id, status] = entries[i];
    const atual = (await listarMonitores()).find((m) => m.id === id);
    if (atual && atual.status !== status) {
      await api('PATCH', `/api/monitores/${encodeURIComponent(id)}/status`, { status });
    }
  }
}

// ---------------------------------------------------------------------------
// Tela (AlocacaoMonitores.tsx)
// ---------------------------------------------------------------------------

async function aguardarAtualizacao(): Promise<void> {
  await page.waitForNetworkIdle({ idleTime: 500, timeout: 10000 });
}

async function abrirAbaAlocacao(): Promise<void> {
  await page.waitForSelector('[data-testid="roteiros-tab"]', { timeout: 10000 });
  const tabRoteiros = await page.$('[data-testid="roteiros-tab"]');
  expect(tabRoteiros).toBeTruthy();
  const roteirosAtiva = await page.evaluate((el) => el?.classList.contains('active'), tabRoteiros);
  if (!roteirosAtiva) await tabRoteiros!.click();

  await page.waitForSelector('[data-testid="roteiros-subaba-alocacao"]', { timeout: 10000 });
  const subAbaAlocacao = await page.$('[data-testid="roteiros-subaba-alocacao"]');
  expect(subAbaAlocacao).toBeTruthy();
  const subAbaAtiva = await page.evaluate((el) => el?.classList.contains('active'), subAbaAlocacao);
  if (!subAbaAtiva) await subAbaAlocacao!.click();

  await page.waitForSelector('[data-testid="alocacao-section"]', { timeout: 10000 });
}

async function tela(): Promise<void> {
  if (!telaDesatualizada) return;
  await page.goto(baseUrl, { waitUntil: 'networkidle2' });
  await abrirAbaAlocacao();
  await page.waitForSelector(`[data-testid="alocacao-class-select"] option[value="${CLASS_ID}"]`, { timeout: 10000 });
  await page.select('[data-testid="alocacao-class-select"]', CLASS_ID);
  await aguardarAtualizacao();
  await page.waitForSelector('[data-testid="monitores-table"]', { timeout: 10000 });
  if (alunosCriados.size > 0) {
    await page.waitForSelector('[data-testid="alocacoes-table"]', { timeout: 10000 });
  }
  telaDesatualizada = false;
}

async function selecionarOpcao(seletor: string, nome: string): Promise<void> {
  const valor = await page.$$eval(
    `${seletor} option`,
    (opcoes, n) => {
      const achada = opcoes.find(
        (o) => (o.textContent || '').trim().startsWith(`${n} `) || (o.textContent || '').trim() === n
      );
      return achada ? (achada as HTMLOptionElement).value : '';
    },
    nome
  );
  if (!valor) throw new Error(`Nenhuma opção começando com "${nome}" em ${seletor}`);
  await page.select(seletor, valor);
}

const textoDe = (seletor: string) => page.$eval(seletor, (el) => el.textContent?.trim() || '');
const linha = (aluno: string) => `[data-testid="alocacao-row-${aluno}"]`;

async function statusDoAluno(aluno: string): Promise<string> {
  await page.waitForSelector(linha(aluno), { timeout: 10000 });
  return textoDe(`${linha(aluno)} [data-testid="alocacao-status"]`);
}

async function monitorDoAluno(aluno: string): Promise<string> {
  await page.waitForSelector(linha(aluno), { timeout: 10000 });
  return textoDe(`${linha(aluno)} [data-testid="alocacao-monitor-nome"]`);
}

async function linhasDeMonitores(): Promise<{ nome: string; status: string; qtd: number }[]> {
  return page.$$eval('[data-testid^="monitor-row-"]', (rows) =>
    rows.map((r) => ({
      nome: r.querySelector('[data-testid="monitor-name"]')?.textContent?.trim() || '',
      status: r.querySelector('[data-testid="monitor-status"]')?.textContent?.trim() || '',
      qtd: Number(r.querySelector('[data-testid="monitor-count"]')?.textContent?.trim() || '0'),
    }))
  );
}

async function contagensDosDisponiveis(): Promise<number[]> {
  return (await linhasDeMonitores()).filter((m) => m.status === 'Disponível').map((m) => m.qtd);
}

async function alocarManualPelaTela(aluno: string, monitor: string): Promise<void> {
  await tela();
  acaoExecutada = true;
  await selecionarOpcao('[data-testid="select-aluno-manual"]', aluno);
  await selecionarOpcao('[data-testid="select-monitor-manual"]', monitor);
  await page.click('[data-testid="btn-alocar-manual"]');
  await aguardarAtualizacao();
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

Before({ tags: '@alocacao' }, async function () {
  acaoExecutada = false;
  telaDesatualizada = true;
  alunosCriados = new Set<string>();
  statusOriginaisMonitores = new Map<string, string>(
    (await listarMonitores()).map((m): [string, string] => [m.id, m.status])
  );
  await limparDadosDeTeste();
  await apiOk('POST', '/api/classes', TURMA);
  browser = await launch({ headless: true });
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
});

After({ tags: '@alocacao' }, async function () {
  try {
    await limparDadosDeTeste();
    await restaurarMonitores();
  } catch (erro) {
    console.log('Limpeza dos dados de teste falhou (o servidor está no ar?):', erro);
  }
  if (browser) await browser.close();
});

// ---------------------------------------------------------------------------
// GIVEN (única definição de "o aluno {string} possui o status {string}")
// ---------------------------------------------------------------------------

Given('o aluno {string} possui o status {string}', async function (nome: string, status: string) {
  if (!acaoExecutada) {
    if (status !== 'Não Alocado') {
      throw new Error(`Como pré-condição só há suporte a "Não Alocado"; para "${status}" use "está alocado ao monitor".`);
    }
    await criarAluno(nome);
    return;
  }
  await tela();
  expect(await statusDoAluno(nome)).toBe(status);
});

Given('os alunos {string} e {string} possuem o status {string}', async function (a1: string, a2: string, status: string) {
  expect(status).toBe('Não Alocado');
  for (const nome of [a1, a2]) await criarAluno(nome);
});

Given('os alunos {string}, {string} e {string} possuem o status {string}', async function (a1: string, a2: string, a3: string, status: string) {
  expect(status).toBe('Não Alocado');
  for (const nome of [a1, a2, a3]) await criarAluno(nome);
});

Given('os alunos {string}, {string}, {string} e {string} possuem o status {string}', async function (a1: string, a2: string, a3: string, a4: string, status: string) {
  expect(status).toBe('Não Alocado');
  for (const nome of [a1, a2, a3, a4]) await criarAluno(nome);
});

Given('o monitor {string} possui o status {string}', async function (nome: string, status: string) {
  await definirStatusMonitor(nome, status);
});

Given('o monitor {string} é o único monitor com o status {string}', async function (nome: string, status: string) {
  await definirUnicoMonitorComStatus(nome, status);
});

Given('os monitores {string} e {string} possuem o status {string}', async function (m1: string, m2: string, status: string) {
  for (const nome of [m1, m2]) await definirStatusMonitor(nome, status);
});

Given('os monitores {string}, {string} e {string} possuem o status {string}', async function (m1: string, m2: string, m3: string, status: string) {
  for (const nome of [m1, m2, m3]) await definirStatusMonitor(nome, status);
});

Given('o aluno {string} está alocado ao monitor {string}', async function (aluno: string, monitor: string) {
  await alocarPelaApi(aluno, monitor);
});

Given('o monitor {string} possui o aluno {string} alocado', async function (monitor: string, aluno: string) {
  await alocarPelaApi(aluno, monitor);
});

Given('o monitor {string} possui os alunos {string} e {string} alocados', async function (monitor: string, a1: string, a2: string) {
  for (const aluno of [a1, a2]) await alocarPelaApi(aluno, monitor);
});

Given('o monitor {string} não possui alunos alocados', async function (monitor: string) {
  await garantirSemAlunos([monitor]);
});

Given('os monitores {string} e {string} não possuem alunos alocados', async function (m1: string, m2: string) {
  await garantirSemAlunos([m1, m2]);
});

Given('os monitores {string}, {string} e {string} não possuem alunos alocados', async function (m1: string, m2: string, m3: string) {
  await garantirSemAlunos([m1, m2, m3]);
});

// ---------------------------------------------------------------------------
// WHEN
// ---------------------------------------------------------------------------

When('aloco o aluno {string} ao monitor {string}', async function (aluno: string, monitor: string) {
  await alocarManualPelaTela(aluno, monitor);
});

When('tento alocar o aluno {string} ao monitor {string}', async function (aluno: string, monitor: string) {
  await alocarManualPelaTela(aluno, monitor);
});

When('removo a alocação do aluno {string}', async function (aluno: string) {
  await tela();
  acaoExecutada = true;
  await page.click(`[data-testid="btn-remover-alocacao-${aluno}"]`);
  await aguardarAtualizacao();
});

When('transfiro o aluno {string} para o monitor {string}', async function (aluno: string, monitor: string) {
  await tela();
  acaoExecutada = true;
  await page.click(`[data-testid="btn-transferir-${aluno}"]`);
  const seletor = `[data-testid="select-transferir-${aluno}"]`;
  await page.waitForSelector(seletor, { timeout: 5000 });
  await selecionarOpcao(seletor, monitor);
  await page.click(`[data-testid="btn-confirmar-transferencia-${aluno}"]`);
  await aguardarAtualizacao();
});

When('solicito a consulta de monitores disponíveis', async function () {
  await tela();
  acaoExecutada = true;
  await page.click('[data-testid="filtro-monitores-disponiveis"]');
  await aguardarAtualizacao();
});

When('executo a alocação automática por ordem {string}', async function (ordem: string) {
  await tela();
  acaoExecutada = true;
  await page.select('[data-testid="select-criterio-auto"]', ordem);
  await page.click('[data-testid="btn-alocar-automatica"]');
  await aguardarAtualizacao();
});

// ---------------------------------------------------------------------------
// THEN
// ---------------------------------------------------------------------------

Then('a alocação é recusada pelo motivo {string}', async function (motivo: string) {
  await page.waitForSelector('[data-testid="alocacao-feedback"]', { timeout: 5000 });
  expect(await textoDe('[data-testid="alocacao-feedback"]')).toContain(motivo);
});

Then('o aluno {string} permanece com o status {string}', async function (aluno: string, status: string) {
  expect(await statusDoAluno(aluno)).toBe(status);
});

Then('o monitor {string} é o único responsável pelo aluno {string}', async function (monitor: string, aluno: string) {
  expect(await monitorDoAluno(aluno)).toContain(monitor);
});

Then('o monitor {string} permanece como o único responsável pelo aluno {string}', async function (monitor: string, aluno: string) {
  expect(await monitorDoAluno(aluno)).toContain(monitor);
});

Then('o monitor {string} não possui o aluno {string} alocado', async function (monitor: string, aluno: string) {
  expect(await monitorDoAluno(aluno)).not.toContain(monitor);
});

Then('o monitor {string} permanece com o status {string}', async function (monitor: string, status: string) {
  const achado = (await linhasDeMonitores()).find((m) => m.nome.startsWith(monitor));
  expect(achado).toBeTruthy();
  expect(achado!.status).toBe(status);
});

Then('a lista de resposta contém os monitores {string} e {string}', async function (m1: string, m2: string) {
  const nomes = (await linhasDeMonitores()).map((m) => m.nome);
  expect(nomes.some((n) => n.startsWith(m1))).toBe(true);
  expect(nomes.some((n) => n.startsWith(m2))).toBe(true);
});

Then('a lista de resposta não contém o monitor {string}', async function (monitor: string) {
  const nomes = (await linhasDeMonitores()).map((m) => m.nome);
  expect(nomes.some((n) => n.startsWith(monitor))).toBe(false);
});

Then('o aluno {string} fica alocado ao monitor {string}', async function (aluno: string, monitor: string) {
  expect(await monitorDoAluno(aluno)).toContain(monitor);
});

Then('o aluno {string} é alocado ao monitor {string}', async function (aluno: string, monitor: string) {
  expect(await monitorDoAluno(aluno)).toContain(monitor);
});

Then('o aluno {string} permanece alocado ao monitor {string}', async function (aluno: string, monitor: string) {
  expect(await monitorDoAluno(aluno)).toContain(monitor);
});

Then('os alunos {string} e {string} permanecem alocados ao monitor {string}', async function (a1: string, a2: string, monitor: string) {
  for (const aluno of [a1, a2]) expect(await monitorDoAluno(aluno)).toContain(monitor);
});

Then('os monitores {string} e {string} possuem exatamente {int} alunos alocados', async function (m1: string, m2: string, qtd: number) {
  const linhas = await linhasDeMonitores();
  for (const nome of [m1, m2]) {
    const achado = linhas.find((m) => m.nome.startsWith(nome));
    expect(achado).toBeTruthy();
    expect(achado!.qtd).toBe(qtd);
  }
});

Then('nenhum aluno possui o status {string}', async function (status: string) {
  const statuses = await page.$$eval('[data-testid="alocacao-status"]', (els) => els.map((e) => e.textContent?.trim() || ''));
  expect(statuses.length).toBeGreaterThan(0);
  expect(statuses.every((s) => s !== status)).toBe(true);
});

Then('um dos monitores possui {int} alunos alocados', async function (qtd: number) {
  expect((await contagensDosDisponiveis()).filter((c) => c === qtd).length).toBeGreaterThanOrEqual(1);
});

Then('o outro monitor possui {int} aluno alocado', async function (qtd: number) {
  expect((await contagensDosDisponiveis()).filter((c) => c === qtd).length).toBeGreaterThanOrEqual(1);
});

Then('um monitor possui {int} alunos alocados', async function (qtd: number) {
  expect((await contagensDosDisponiveis()).filter((c) => c === qtd).length).toBe(1);
});

Then('dois monitores possuem {int} aluno alocado', async function (qtd: number) {
  expect((await contagensDosDisponiveis()).filter((c) => c === qtd).length).toBe(2);
});