import { Given, When, Then, Before, After, setDefaultTimeout } from '@cucumber/cucumber';
import expect from 'expect';
import {
  serverUrl,
  cpfDo,
  roteiroDe,
  garantirAluno,
  garantirTurma,
  matricular,
  cadastrarRoteiroAberto,
  encerrarPrazo,
  abrirRoteiro,
  salvarQuestao,
  responderQuestoes,
  buscarProgresso,
  buscarResposta,
  iniciarCenario,
  encerrarCenario
} from './responder-roteiro-helpers';

setDefaultTimeout(30 * 1000);

// Última resposta do servidor, conferida pelos passos "Then"
let ultimaResposta: Response;
let corpoDaUltimaResposta: any;

async function guardar(response: Response): Promise<void> {
  ultimaResposta = response;
  corpoDaUltimaResposta = await response.json();
}

// O servidor pausa a gravação no início e, no fim, volta ao estado do arquivo de dados
Before({ tags: '@responder-servico' }, async function () {
  await iniciarCenario();
});

After({ tags: '@responder-servico' }, async function () {
  await encerrarCenario();
});

// --- Given ---

Given('o aluno {string} com CPF {string} está matriculado na turma {string}', async function (nome: string, cpf: string, turma: string) {
  await garantirAluno(nome, cpf);
  await matricular(turma, nome);
});

Given('o aluno {string} com CPF {string} não está matriculado na turma {string}', async function (nome: string, cpf: string, turma: string) {
  await garantirAluno(nome, cpf);
  await garantirTurma(turma);
});

Given(
  'o roteiro {string} da turma {string} está aberto e possui {int} questões de texto',
  async function (titulo: string, turma: string, totalQuestoes: number) {
    await cadastrarRoteiroAberto(titulo, turma, totalQuestoes);
  }
);

Given('o aluno {string} abriu o roteiro {string}', async function (nome: string, titulo: string) {
  expect((await abrirRoteiro(nome, titulo)).status).toBe(200);
});

Given(
  'o aluno {string} respondeu a questão {int} do roteiro {string}, levando {string} segundos',
  async function (nome: string, numero: number, titulo: string, tempo: string) {
    await responderQuestoes(nome, titulo, [{ numero, tempo: Number(tempo) }]);
  }
);

Given(
  'o aluno {string} respondeu as questões {int} e {int} do roteiro {string}, levando {string} e {string} segundos, respectivamente',
  async function (nome: string, q1: number, q2: number, titulo: string, tempo1: string, tempo2: string) {
    await responderQuestoes(nome, titulo, [{ numero: q1, tempo: Number(tempo1) }, { numero: q2, tempo: Number(tempo2) }]);
  }
);

Given(
  'o aluno {string} respondeu as questões {int}, {int} e {int} do roteiro {string}',
  async function (nome: string, q1: number, q2: number, q3: number, titulo: string) {
    await responderQuestoes(nome, titulo, [q1, q2, q3].map(numero => ({ numero, tempo: 30 })));
  }
);

Given('o prazo do roteiro {string} se encerrou', async function (titulo: string) {
  await encerrarPrazo(titulo);
});

// --- When ---

When(
  'o aluno {string} envia a resposta {string} para a questão {int} do roteiro {string}, após {string} segundos',
  async function (nome: string, valor: string, numero: number, titulo: string, tempo: string) {
    await guardar(await salvarQuestao(nome, titulo, numero, Number(tempo), valor));
  }
);

When('o aluno {string} abre novamente o roteiro {string}', async function (nome: string, titulo: string) {
  await guardar(await abrirRoteiro(nome, titulo));
  expect(ultimaResposta.status).toBe(200);
});

When('o aluno {string} tenta abrir o roteiro {string}', async function (nome: string, titulo: string) {
  await guardar(await abrirRoteiro(nome, titulo));
});

When('o aluno {string} confirma o envio do roteiro {string}', async function (nome: string, titulo: string) {
  await guardar(await fetch(`${serverUrl}/api/students/${cpfDo(nome)}/roteiros/${roteiroDe(titulo).id}/enviar`, { method: 'POST' }));
});

When('o aluno {string} consulta a lista dos seus roteiros', async function (nome: string) {
  await guardar(await fetch(`${serverUrl}/api/students/${cpfDo(nome)}/roteiros`));
  expect(ultimaResposta.status).toBe(200);
});

// --- Then ---

Then(
  'o sistema armazena a resposta {string} do aluno {string} para a questão {int} do roteiro {string}',
  async function (valor: string, nome: string, numero: number, titulo: string) {
    const resposta = await buscarResposta(nome, titulo, numero);
    expect(resposta).toMatchObject({ valor, status: 'respondida' });
  }
);

Then(
  'o sistema não armazena a resposta {string} do aluno {string} para a questão {int} do roteiro {string}',
  async function (valor: string, nome: string, numero: number, titulo: string) {
    const resposta = await buscarResposta(nome, titulo, numero);
    expect(resposta?.valor).not.toBe(valor);
  }
);

Then(
  'o sistema registra {string} segundos como tempo do aluno {string} na questão {int} do roteiro {string}',
  async function (tempo: string, nome: string, numero: number, titulo: string) {
    const resposta = await buscarResposta(nome, titulo, numero);
    expect(resposta?.tempo).toBe(Number(tempo));
  }
);

Then(
  'o sistema apresenta a questão {int} como a próxima questão a ser respondida pelo aluno {string}',
  async function (numero: number, _nome: string) {
    expect(corpoDaUltimaResposta.proximaQuestaoId).toBe(corpoDaUltimaResposta.questoes[numero - 1].id);
  }
);

Then(
  'o sistema marca o roteiro {string} como {string} pelo aluno {string}',
  async function (titulo: string, status: string, nome: string) {
    expect((await buscarProgresso(nome, titulo))?.status).toBe(status);
  }
);

Then(
  'o sistema registra a data e a hora de envio do roteiro {string} para o aluno {string}',
  async function (titulo: string, nome: string) {
    const dataEnvio = (await buscarProgresso(nome, titulo))?.dataEnvio;
    expect(Number.isNaN(Date.parse(dataEnvio))).toBe(false);
  }
);

Then(
  'o sistema registra as questões {int} e {int} do roteiro {string} como não respondidas pelo aluno {string}',
  async function (q1: number, q2: number, titulo: string, nome: string) {
    for (const numero of [q1, q2]) {
      expect((await buscarResposta(nome, titulo, numero))?.status).toBe('nao_respondida');
    }
  }
);

Then(
  'o sistema registra o prazo do roteiro {string} como data e hora de envio do aluno {string}',
  async function (titulo: string, nome: string) {
    const todos = await (await fetch(`${serverUrl}/api/roteiros`)).json();
    const roteiro = todos.find((r: any) => r.id === roteiroDe(titulo).id);
    expect((await buscarProgresso(nome, titulo))?.dataEnvio).toBe(new Date(roteiro.prazoEntrega).toISOString());
  }
);

Then('o sistema recusa a operação com a mensagem {string}', async function (mensagem: string) {
  expect(ultimaResposta.status).toBeGreaterThanOrEqual(400);
  expect(corpoDaUltimaResposta.error).toBe(mensagem);
});

Then(
  'o sistema não registra nenhuma resposta do aluno {string} no roteiro {string}',
  async function (nome: string, titulo: string) {
    expect(await buscarProgresso(nome, titulo)).toBeUndefined();
  }
);
