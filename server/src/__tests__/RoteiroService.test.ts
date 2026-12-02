import { describe, beforeEach, test, expect } from '@jest/globals';
import { RoteiroService } from '../services/RoteiroService';
import { RoteiroList } from '../models/RoteiroList';
import { QuestaoList } from '../models/QuestaoList';
import { Questao } from '../models/Questao';

function esperadoIsoLocal(
  ddMmAaaa: string,
  hora: number,
  minuto: number,
  segundo: number
): string {
  const [diaStr, mesStr, anoStr] = ddMmAaaa.split('/');
  const data = new Date(
    Number(anoStr),
    Number(mesStr) - 1,
    Number(diaStr),
    hora,
    minuto,
    segundo,
    0
  );
  return data.toISOString();
}

describe('RoteiroService - Testes de Unidade', () => {
  let lista: RoteiroList;
  let questoes: QuestaoList;
  let turmasValidas: Set<string>;
  let roteirosComRespostas: Set<string>;
  let service: RoteiroService;

  const turmaId = 'Engenharia de Software e Sistemas-2026-2';

  beforeEach(() => {
    lista = new RoteiroList();
    questoes = new QuestaoList();
    turmasValidas = new Set<string>([turmaId]);
    roteirosComRespostas = new Set<string>();

    questoes.add(new Questao('q1', 'Criar repositório', 'texto', null, 'Criar repositório'));
    questoes.add(new Questao('q2', 'Criar branch', 'texto', null, 'Criar branch'));
    questoes.add(new Questao('q3', 'Resolver conflito', 'texto', null, 'Resolver conflito'));
    questoes.add(new Questao('q4', 'Introdução ao GitHub', 'texto', null, 'Introdução ao GitHub'));

    service = new RoteiroService(lista, questoes, {
      turmaExiste: (idTurma: string) => turmasValidas.has(idTurma),
      possuiRespostas: (idRoteiro: string) => roteirosComRespostas.has(idRoteiro),
    });
  });

  // --- INSERÇÃO ---

  test('deve inserir um novo roteiro completo com sucesso', () => {
    const roteiro = service.inserirRoteiro({
      titulo: 'Tutorial de Git',
      descricao: 'Prática de versionamento com commits, branches e merge',
      turmaIds: [turmaId],
      dataAbertura: '10/11/2026',
      prazoEntrega: '17/11/2026',
      questaoIds: ['q1', 'q2', 'q3'],
    });

    expect(roteiro.getTitulo()).toBe('Tutorial de Git');
    expect(roteiro.getDescricao()).toBe(
      'Prática de versionamento com commits, branches e merge'
    );
    expect(roteiro.getTurmaIds()).toEqual([turmaId]);
    expect(roteiro.usadoPelaTurma(turmaId)).toBe(true);
    expect(roteiro.getDataAbertura()).toBe(esperadoIsoLocal('10/11/2026', 0, 0, 0));
    expect(roteiro.getPrazoEntrega()).toBe(esperadoIsoLocal('17/11/2026', 23, 59, 0));
    expect(roteiro.getQuestaoIds()).toEqual(['q1', 'q2', 'q3']);
    expect(roteiro.getTotalQuestoes()).toBe(3);
    expect(lista.findByTitulo('Tutorial de Git', turmaId)).toBeDefined();
  });

  test('deve bloquear inserção de roteiro sem título e manter estado anterior da turma', () => {
    const existente = service.inserirRoteiro({
      titulo: 'Introdução ao GitHub',
      descricao: 'Conceitos básicos',
      turmaIds: [turmaId],
      dataAbertura: '01/11/2026',
      prazoEntrega: '10/11/2026',
      questaoIds: ['q4'],
    });

    expect(() =>
      service.inserirRoteiro({
        titulo: '   ',
        descricao: 'Prática de commits',
        turmaIds: [turmaId],
        dataAbertura: '10/11/2026',
        prazoEntrega: '17/11/2026',
        questaoIds: ['q1'],
      })
    ).toThrow('O título do roteiro é obrigatório');

    const roteirosDaTurma = lista.listByTitulo(turmaId);
    expect(roteirosDaTurma).toHaveLength(1);
    expect(roteirosDaTurma[0].getId()).toBe(existente.getId());
    expect(roteirosDaTurma[0].getTitulo()).toBe('Introdução ao GitHub');
  });

  test('deve bloquear inserção de roteiro com prazo anterior à data de abertura', () => {
    expect(() =>
      service.inserirRoteiro({
        titulo: 'Tutorial de Git',
        turmaIds: [turmaId],
        dataAbertura: '17/11/2026',
        prazoEntrega: '10/11/2026',
        questaoIds: ['q1'],
      })
    ).toThrow('Prazo de entrega inválido: não pode ser anterior à data de abertura');

    expect(lista.findByTitulo('Tutorial de Git', turmaId)).toBeUndefined();
    expect(lista.getAll()).toHaveLength(0);
  });

  test('deve bloquear inserção de roteiro com título duplicado na mesma turma', () => {
    service.inserirRoteiro({
      titulo: 'Tutorial de Git',
      turmaIds: [turmaId],
      dataAbertura: '10/11/2026',
      prazoEntrega: '17/11/2026',
      questaoIds: ['q1'],
    });

    expect(() =>
      service.inserirRoteiro({
        titulo: 'Tutorial de Git',
        turmaIds: [turmaId],
        dataAbertura: '12/11/2026',
        prazoEntrega: '20/11/2026',
        questaoIds: ['q2'],
      })
    ).toThrow(`Já existe um roteiro com o título "Tutorial de Git" na turma "${turmaId}"`);

    const daTurma = lista
      .getAll()
      .filter((r) => r.usadoPelaTurma(turmaId) && r.getTitulo() === 'Tutorial de Git');
    expect(daTurma).toHaveLength(1);
  });

  // --- ATUALIZAÇÃO ---

  test('deve atualizar prazo e questões preservando título, descrição e demais dados', () => {
    const criado = service.inserirRoteiro({
      titulo: 'Tutorial de Git',
      descricao: 'Prática de versionamento',
      turmaIds: [turmaId],
      dataAbertura: '10/11/2026',
      prazoEntrega: '17/11/2026',
      questaoIds: ['q1', 'q2'],
    });

    const atualizado = service.atualizarRoteiro(criado.getId(), {
      prazoEntrega: '24/11/2026',
      questaoIds: [...criado.getQuestaoIds(), 'q3'],
    });

    expect(atualizado.getPrazoEntrega()).toBe(esperadoIsoLocal('24/11/2026', 23, 59, 0));
    expect(atualizado.getQuestaoIds()).toEqual(['q1', 'q2', 'q3']);
    expect(atualizado.getTotalQuestoes()).toBe(3);
    expect(atualizado.getTitulo()).toBe('Tutorial de Git');
    expect(atualizado.getDescricao()).toBe('Prática de versionamento');
    expect(atualizado.getTurmaIds()).toEqual([turmaId]);
    expect(atualizado.getDataAbertura()).toBe(esperadoIsoLocal('10/11/2026', 0, 0, 0));
  });

  test('deve atualizar o título de um roteiro e remover referência ao título antigo na busca', () => {
    const criado = service.inserirRoteiro({
      titulo: 'Tutorial de Git',
      turmaIds: [turmaId],
      dataAbertura: '10/11/2026',
      prazoEntrega: '17/11/2026',
      questaoIds: ['q1'],
    });

    const atualizado = service.atualizarRoteiro(criado.getId(), {
      titulo: 'Tutorial Avançado de Git',
    });

    expect(atualizado.getTitulo()).toBe('Tutorial Avançado de Git');
    expect(lista.findByTitulo('Tutorial Avançado de Git', turmaId)).toBeDefined();
    expect(lista.findByTitulo('Tutorial de Git', turmaId)).toBeUndefined();
  });

  test('deve bloquear atualização removendo o título e manter o título anterior', () => {
    const criado = service.inserirRoteiro({
      titulo: 'Tutorial de Git',
      turmaIds: [turmaId],
      dataAbertura: '10/11/2026',
      prazoEntrega: '17/11/2026',
      questaoIds: ['q1'],
    });

    expect(() =>
      service.atualizarRoteiro(criado.getId(), {
        titulo: '',
      })
    ).toThrow('O título do roteiro é obrigatório');

    expect(lista.findById(criado.getId())?.getTitulo()).toBe('Tutorial de Git');
  });

  test('deve bloquear atualização para um título já existente na mesma turma', () => {
    service.inserirRoteiro({
      titulo: 'Tutorial de Git',
      turmaIds: [turmaId],
      dataAbertura: '10/11/2026',
      prazoEntrega: '17/11/2026',
      questaoIds: ['q1'],
    });

    const intro = service.inserirRoteiro({
      titulo: 'Introdução ao GitHub',
      turmaIds: [turmaId],
      dataAbertura: '10/11/2026',
      prazoEntrega: '17/11/2026',
      questaoIds: ['q4'],
    });

    expect(() =>
      service.atualizarRoteiro(intro.getId(), {
        titulo: 'Tutorial de Git',
      })
    ).toThrow(`Já existe um roteiro com o título "Tutorial de Git" na turma "${turmaId}"`);

    expect(lista.findById(intro.getId())?.getTitulo()).toBe('Introdução ao GitHub');
  });

  // --- REMOÇÃO ---

  test('deve remover roteiro sem respostas de alunos', () => {
    const criado = service.inserirRoteiro({
      titulo: 'Tutorial de Git',
      turmaIds: [turmaId],
      dataAbertura: '10/11/2026',
      prazoEntrega: '17/11/2026',
      questaoIds: ['q1', 'q2', 'q3'],
    });

    const removido = service.removerRoteiro(criado.getId());
    expect(removido).toBe(true);
    expect(lista.findById(criado.getId())).toBeUndefined();
  });

  test('deve bloquear remoção de roteiro com respostas de alunos', () => {
    const criado = service.inserirRoteiro({
      titulo: 'Tutorial de Git',
      turmaIds: [turmaId],
      dataAbertura: '10/11/2026',
      prazoEntrega: '17/11/2026',
      questaoIds: ['q1'],
    });

    roteirosComRespostas.add(criado.getId());

    expect(() => service.removerRoteiro(criado.getId())).toThrow(
      'Não é possível remover o roteiro pois ele já possui respostas de alunos'
    );

    const preservado = lista.findById(criado.getId());
    expect(preservado).toBeDefined();
    expect(preservado?.getTitulo()).toBe('Tutorial de Git');
  });
});