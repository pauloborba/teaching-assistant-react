import { RespostaQuestao } from '../models/RespostaQuestao';

describe('RespostaQuestao', () => {
  test('com valor, guarda os dados e fica respondida', () => {
    const resposta = new RespostaQuestao('q1', 'Minha resposta', 42);

    expect(resposta.getQuestaoId()).toBe('q1');
    expect(resposta.getValor()).toBe('Minha resposta');
    expect(resposta.getTempo()).toBe(42);
    expect(resposta.getNota()).toBeNull();
    expect(resposta.getStatus()).toBe('respondida');
  });

  test('sem valor, fica não respondida', () => {
    const resposta = new RespostaQuestao('q1', '', 15);

    expect(resposta.getValor()).toBeNull();
    expect(resposta.getStatus()).toBe('nao_respondida');
  });

  test('recusa tempo negativo', () => {
    expect(() => new RespostaQuestao('q1', 'Minha resposta', -1)).toThrow(
      'Tempo de resposta deve ser um número não negativo'
    );
  });

  test('toJSON e fromJSON preservam a resposta', () => {
    const original = new RespostaQuestao('q1', 'Minha resposta', 10, 7);

    expect(original.toJSON()).toEqual({
      questaoId: 'q1', valor: 'Minha resposta', tempo: 10, status: 'respondida', nota: 7
    });
    expect(RespostaQuestao.fromJSON(original.toJSON()).toJSON()).toEqual(original.toJSON());
  });
});
