import request from 'supertest';
import { app, studentSet, classes, questaoList, roteiroList, roteiroAlunoList } from '../server';

const CPF = '999.888.777-66';
const ABERTURA = '2026-11-01T00:00:00.000Z';
const PRAZO = '2026-12-31T23:59:00.000Z';

// Cria a turma pela API e matricula o aluno de teste
async function criarTurmaComAluno(year: number, semester: number): Promise<string> {
  const turma = await request(app).post('/api/classes').send({ topic: 'ESS', year, semester });
  await request(app).post(`/api/classes/${turma.body.id}/enroll`).send({ studentCPF: CPF });
  return turma.body.id;
}

// Cadastra o roteiro da turma pela rota do cadastro de roteiros, com "totalQuestoes" questões
async function criarRoteiro(turmaId: string, titulo: string, totalQuestoes: number): Promise<string> {
  const questaoIds: string[] = [];
  for (let i = 1; i <= totalQuestoes; i++) {
    const questao = await request(app).post('/api/questoes')
      .send({ titulo: `${titulo} - questão ${i}`, enunciado: `Enunciado ${i}`, tipo: 'texto' });
    questaoIds.push(questao.body.id);
  }
  const roteiro = await request(app).post('/api/roteiros')
    .send({ titulo, dataAbertura: ABERTURA, prazoEntrega: PRAZO, questaoIds, turmaIds: [turmaId] });
  return roteiro.body.id;
}

// Grava as respostas corrigidas do aluno: "acertos" questões com nota 10 e "erros" com nota 0
async function cadastrarResultado(turmaId: string, titulo: string, acertos: number, erros: number, dias: number) {
  const roteiroId = await criarRoteiro(turmaId, titulo, acertos + erros);
  const notas = [...Array(acertos).fill(10), ...Array(erros).fill(0)];
  return request(app).post('/api/relatorio-roteiro/teste/respostas-corrigidas')
    .send({ roteiroId, studentCPF: CPF, turmaId, notas, diasAteEnvio: dias });
}

function pedirRelatorio(query: any) {
  return request(app).get('/api/relatorio-roteiro').query(query);
}

describe('API do relatório de desempenho do roteiro', () => {
  let atual: string;
  let passada1: string;
  let passada2: string;

  beforeEach(async () => {
    roteiroAlunoList.clear();
    roteiroList.clear();
    questaoList.clear();
    classes.getAllClasses().forEach(c => classes.removeClass(c.getClassId()));
    studentSet.getAllStudents().forEach(s => studentSet.removeStudent(s.getCPF()));
    await request(app).post('/api/students').send({ name: 'Aluno Teste', cpf: CPF, email: 'aluno@teste.com' });

    atual = await criarTurmaComAluno(2026, 2);
    passada1 = await criarTurmaComAluno(2025, 1);
    passada2 = await criarTurmaComAluno(2025, 2);
  });

  describe('GET /api/relatorio-roteiro', () => {
    test('devolve a turma atual e a média das turmas passadas', async () => {
      await cadastrarResultado(atual, 'Roteiro 1', 8, 2, 1);
      await cadastrarResultado(passada1, 'Roteiro 1', 6, 4, 3);
      await cadastrarResultado(passada2, 'Roteiro 1', 8, 2, 1);

      const response = await pedirRelatorio({ turmaAtual: atual, roteiro: 'Roteiro 1', passadas: [passada1, passada2] });

      expect(response.status).toBe(200);
      expect(response.body).toEqual([
        { turma: 'ESS - 2026.2', mediaAcertos: 8, mediaErros: 2, mediaTempoEntrega: 1 },
        { turma: 'Média das turmas passadas', mediaAcertos: 7, mediaErros: 3, mediaTempoEntrega: 2 }
      ]);
    });

    test('aceita uma única turma passada', async () => {
      await cadastrarResultado(atual, 'Roteiro 1', 8, 2, 1);
      await cadastrarResultado(passada1, 'Roteiro 1', 6, 4, 3);

      const response = await pedirRelatorio({ turmaAtual: atual, roteiro: 'Roteiro 1', passadas: passada1 });

      expect(response.status).toBe(200);
      expect(response.body[1]).toEqual({ turma: 'Média das turmas passadas', mediaAcertos: 6, mediaErros: 4, mediaTempoEntrega: 3 });
    });

    test('turma atual sem resultados devolve só a média das passadas', async () => {
      await criarRoteiro(atual, 'Roteiro 1', 10);
      await cadastrarResultado(passada1, 'Roteiro 1', 6, 4, 3);

      const response = await pedirRelatorio({ turmaAtual: atual, roteiro: 'Roteiro 1', passadas: passada1 });

      expect(response.status).toBe(200);
      expect(response.body.map((l: any) => l.turma)).toEqual(['Média das turmas passadas']);
    });

    test('sem turmas passadas responde 400 com a mensagem de erro', async () => {
      await cadastrarResultado(atual, 'Roteiro 1', 8, 2, 1);

      const response = await pedirRelatorio({ turmaAtual: atual, roteiro: 'Roteiro 1' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Não é possível fazer essa operação!');
    });

    test('sem turma atual informada responde 400 com a mensagem de erro', async () => {
      await cadastrarResultado(passada1, 'Roteiro 1', 6, 4, 3);

      const response = await pedirRelatorio({ roteiro: 'Roteiro 1', passadas: passada1 });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Não é possível fazer essa operação!');
    });

    test('turma passada inexistente responde 400 com a mensagem de erro', async () => {
      await cadastrarResultado(atual, 'Roteiro 1', 8, 2, 1);

      const response = await pedirRelatorio({ turmaAtual: atual, roteiro: 'Roteiro 1', passadas: 'ESS-2019-1' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Não é possível fazer essa operação!');
    });

    test('roteiro que nenhuma turma tem responde 400 com a mensagem de erro', async () => {
      await cadastrarResultado(atual, 'Roteiro 1', 8, 2, 1);
      await cadastrarResultado(passada1, 'Roteiro 1', 6, 4, 3);

      const response = await pedirRelatorio({ turmaAtual: atual, roteiro: 'Roteiro 9', passadas: passada1 });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Não é possível fazer essa operação!');
    });
  });

  describe('rota de apoio aos testes (respostas corrigidas)', () => {
    test('grava as respostas corrigidas de um aluno', async () => {
      const response = await cadastrarResultado(atual, 'Roteiro 1', 8, 2, 1);

      expect(response.status).toBe(201);
      expect(roteiroAlunoList.getAll()).toHaveLength(1);
      expect(roteiroAlunoList.getAll()[0].getStatus()).toBe('enviado');
    });

    test('recusa quando falta nota para alguma questão', async () => {
      const roteiroId = await criarRoteiro(atual, 'Roteiro 1', 3);

      const response = await request(app).post('/api/relatorio-roteiro/teste/respostas-corrigidas')
        .send({ roteiroId, studentCPF: CPF, turmaId: atual, notas: [10, 10], diasAteEnvio: 1 });

      expect(response.status).toBe(400);
    });

    test('responde 404 para roteiro que não existe', async () => {
      const response = await request(app).post('/api/relatorio-roteiro/teste/respostas-corrigidas')
        .send({ roteiroId: 'nao-existe', studentCPF: CPF, turmaId: atual, notas: [10], diasAteEnvio: 1 });

      expect(response.status).toBe(404);
    });

    test('apaga as respostas de um roteiro sem mexer nas dos outros', async () => {
      await cadastrarResultado(atual, 'Roteiro 1', 8, 2, 1);
      await cadastrarResultado(passada1, 'Roteiro 1', 6, 4, 3);
      const roteiroDaAtual = roteiroList.findByTitulo('Roteiro 1', atual)!;

      const response = await request(app).delete(`/api/relatorio-roteiro/teste/respostas-corrigidas/${roteiroDaAtual.getId()}`);

      expect(response.status).toBe(204);
      expect(roteiroAlunoList.getAll().map(ra => ra.getTurmaId())).toEqual([passada1]);
    });
  });
});
