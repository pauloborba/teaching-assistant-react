import request from 'supertest';
import { app, studentSet, classes, questaoList, roteiroList, roteiroAlunoList } from '../server';
import { Student } from '../models/Student';
import { Class } from '../models/Class';
import { Questao } from '../models/Questao';
import { Roteiro } from '../models/Roteiro';
import { RoteiroAluno } from '../models/RoteiroAluno';
import { DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA } from '../models/EspecificacaoDoCalculoDaMedia';

const CPF_MATRICULADO = '11122233344';
const CPF_FORA_DA_TURMA = '55566677788';
const TURMA_ID = 'ED-2026-2';


const DIA = 24 * 60 * 60 * 1000;
const diasAPartirDeHoje = (dias: number) => new Date(Date.now() + dias * DIA).toISOString();

const rota = (cpf: string, roteiroId: string, sufixo = '') => `/api/students/${cpf}/roteiros/${roteiroId}${sufixo}`;

describe('API de responder roteiros', () => {
  beforeEach(() => {
    studentSet.getAllStudents().forEach(s => studentSet.removeStudent(s.getCPF()));
    classes.getAllClasses().forEach(c => classes.removeClass(c.getClassId()));
    questaoList.clear();
    roteiroList.clear();
    roteiroAlunoList.clear();

    studentSet.addStudent(new Student('Maria Silva', CPF_MATRICULADO, 'maria@email.com'));
    studentSet.addStudent(new Student('Pedro Nunes', CPF_FORA_DA_TURMA, 'pedro@email.com'));
    classes.addClass(new Class('ED', 2, 2026, DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA))
      .addEnrollment(studentSet.findStudentByCPF(CPF_MATRICULADO)!);

    questaoList.add(new Questao('q1', 'O que é um fator de balanceamento?', 'texto'));
    questaoList.add(new Questao('q2', 'Quando ocorre uma rotação dupla?', 'texto'));

    roteiroList.add(new Roteiro({
      id: 'aberto', titulo: 'Roteiro 3 - Árvores AVL',
      dataAbertura: diasAPartirDeHoje(-1), prazoEntrega: diasAPartirDeHoje(7),
      questaoIds: ['q1', 'q2'], turmaIds: [TURMA_ID]
    }));
  });

  test('GET /roteiros lista os roteiros da turma do aluno com a situação', async () => {
    const response = await request(app).get(`/api/students/${CPF_MATRICULADO}/roteiros`);

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0]).toMatchObject({ id: 'aberto', situacao: 'nao_iniciado', totalQuestoes: 2 });
  });

  test('POST /abrir abre o roteiro para o aluno da turma e recusa quem não está matriculado', async () => {
    const aberto = await request(app).post(rota(CPF_MATRICULADO, 'aberto', '/abrir'));
    expect(aberto.status).toBe(200);
    expect(aberto.body.proximaQuestaoId).toBe('q1');
    expect(aberto.body.questoes.map((q: any) => q.id)).toEqual(['q1', 'q2']);

    const recusado = await request(app).post(rota(CPF_FORA_DA_TURMA, 'aberto', '/abrir'));
    expect(recusado.status).toBe(403);
    expect(recusado.body.error).toBe('Você não está matriculado na turma deste roteiro.');
  });

  test('PUT /questoes grava resposta e tempo, e POST /enviar só conclui com todas respondidas', async () => {
    await request(app).post(rota(CPF_MATRICULADO, 'aberto', '/abrir'));

    const salvo = await request(app).put(rota(CPF_MATRICULADO, 'aberto', '/questoes/q1'))
      .send({ tempo: 42, valor: 'É a diferença de altura entre as subárvores.' });
    expect(salvo.status).toBe(200);
    expect(salvo.body.progresso.respostas[0]).toMatchObject({ questaoId: 'q1', tempo: 42, status: 'respondida' });
    expect(salvo.body.proximaQuestaoId).toBe('q2');

    const pendente = await request(app).post(rota(CPF_MATRICULADO, 'aberto', '/enviar'));
    expect(pendente.status).toBe(400);
    expect(pendente.body.error).toBe('Responda todas as questões antes de enviar o roteiro.');

    await request(app).put(rota(CPF_MATRICULADO, 'aberto', '/questoes/q2')).send({ tempo: 30, valor: 'Resposta 2' });
    const enviado = await request(app).post(rota(CPF_MATRICULADO, 'aberto', '/enviar'));
    expect(enviado.status).toBe(200);
    expect(enviado.body.status).toBe('respondido');
    expect(enviado.body.dataEnvio).not.toBeNull();
  });

  test('depois do prazo, recusa a resposta com prazoEncerrado e envia o roteiro automaticamente', async () => {
    roteiroList.add(new Roteiro({
      id: 'encerrado', titulo: 'Roteiro 2 - Pilhas',
      dataAbertura: diasAPartirDeHoje(-10), prazoEntrega: diasAPartirDeHoje(-1),
      questaoIds: ['q1', 'q2'], turmaIds: [TURMA_ID]
    }));
    roteiroAlunoList.add(new RoteiroAluno('encerrado', CPF_MATRICULADO, TURMA_ID)); // ficou em andamento

    const response = await request(app).put(rota(CPF_MATRICULADO, 'encerrado', '/questoes/q1'))
      .send({ tempo: 10, valor: 'Resposta atrasada' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'O prazo para responder este roteiro já se encerrou.', prazoEncerrado: true });
    expect(roteiroAlunoList.findBy('encerrado', CPF_MATRICULADO)?.getStatus()).toBe('enviado');
  });
});
