import { RoteiroAluno, MENSAGEM_PRAZO_ENCERRADO, MENSAGEM_QUESTOES_PENDENTES } from '../models/RoteiroAluno';
import { Roteiro } from '../models/Roteiro';
import { Questao } from '../models/Questao';

const PRAZO = '2026-11-17T23:59:00.000Z';
const DURANTE_O_PRAZO = new Date('2026-11-12T10:00:00.000Z');
const DEPOIS_DO_PRAZO = new Date('2026-11-18T00:00:00.000Z');

const questao1 = new Questao('q1', 'O que é um fator de balanceamento?', 'texto');
const questao2 = new Questao('q2', 'Quando ocorre uma rotação dupla?', 'texto');

describe('RoteiroAluno', () => {
  let roteiro: Roteiro;
  let progresso: RoteiroAluno;

  beforeEach(() => {
    roteiro = new Roteiro({
      id: 'r1',
      titulo: 'Roteiro 3 - Árvores AVL',
      dataAbertura: '2026-11-10T00:00:00.000Z',
      prazoEntrega: PRAZO,
      questaoIds: ['q1', 'q2'],
      turmaIds: ['ED-2026-2']
    });
    progresso = new RoteiroAluno('r1', '11122233344', 'ED-2026-2');
  });

  test('acumula o tempo da questão e mantém a resposta quando volta sem novo valor', () => {
    progresso.salvarQuestao(roteiro, questao1, 40, DURANTE_O_PRAZO, 'Resposta original');
    progresso.salvarQuestao(roteiro, questao1, 20, DURANTE_O_PRAZO);

    expect(progresso.findResposta('q1')?.getTempo()).toBe(60);
    expect(progresso.findResposta('q1')?.getValor()).toBe('Resposta original');
    expect(progresso.proximaQuestao(roteiro)).toBe('q2');
  });

  test('recusa resposta depois do prazo sem alterar o que já estava registrado', () => {
    progresso.salvarQuestao(roteiro, questao1, 30, DURANTE_O_PRAZO, 'Resposta no prazo');

    expect(() => progresso.salvarQuestao(roteiro, questao1, 10, DEPOIS_DO_PRAZO, 'Resposta atrasada'))
      .toThrow(MENSAGEM_PRAZO_ENCERRADO);
    expect(progresso.findResposta('q1')?.getValor()).toBe('Resposta no prazo');
    expect(progresso.findResposta('q1')?.getTempo()).toBe(30);
  });

  test('só conclui com todas as questões respondidas', () => {
    progresso.salvarQuestao(roteiro, questao1, 40, DURANTE_O_PRAZO, 'Resposta 1');

    expect(() => progresso.concluir(roteiro, DURANTE_O_PRAZO)).toThrow(MENSAGEM_QUESTOES_PENDENTES);
    expect(progresso.getStatus()).toBe('em_andamento');

    progresso.salvarQuestao(roteiro, questao2, 60, DURANTE_O_PRAZO, 'Resposta 2');
    progresso.concluir(roteiro, DURANTE_O_PRAZO);

    expect(progresso.getStatus()).toBe('respondido');
    expect(progresso.getDataEnvio()).toEqual(DURANTE_O_PRAZO);
  });

  test('envia automaticamente depois do prazo, com a data do prazo e as pendentes não respondidas', () => {
    progresso.salvarQuestao(roteiro, questao1, 30, DURANTE_O_PRAZO, 'Resposta 1');

    expect(progresso.enviarSePrazoAcabou(roteiro, DURANTE_O_PRAZO)).toBe(false);
    expect(progresso.enviarSePrazoAcabou(roteiro, DEPOIS_DO_PRAZO)).toBe(true);

    expect(progresso.getStatus()).toBe('enviado');
    expect(progresso.getDataEnvio()).toEqual(new Date(PRAZO));
    expect(progresso.findResposta('q1')?.getTempo()).toBe(30);
    expect(progresso.findResposta('q2')?.toJSON()).toEqual({
      questaoId: 'q2', valor: null, tempo: 0, status: 'nao_respondida', nota: null
    });
  });
});
