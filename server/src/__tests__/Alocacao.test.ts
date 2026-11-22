import { Class } from '../models/Class';
import { Student } from '../models/Student';
import { Monitor, MonitorList, StatusMonitor } from '../models/Monitor';
import { AlocacaoList, StatusAluno } from '../models/Alocacao';
import { AlocacaoService } from '../services/AlocacaoService';
import { DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA } from '../models/EspecificacaoDoCalculoDaMedia';

describe('Feature: Alocação de alunos a monitores', () => {
  let turma: Class;
  let monitorList: MonitorList;
  let alocacaoList: AlocacaoList;
  let service: AlocacaoService;

  const criarAluno = (nome: string, cpf: string) => {
    const emailLimpo = nome
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const s = new Student(nome, cpf, `${emailLimpo}@cin.ufpe.br`);
    turma.addEnrollment(s);
    return s;
  };

  // Consultas na linguagem do domínio (Gherkin)
  const monitorDe = (aluno: Student): Monitor | undefined =>
    alocacaoList.findByAlunoAndClass(aluno.getCPF(), turma.getClassId())?.getMonitor();

  const alunosDe = (monitor: Monitor): string[] =>
    alocacaoList
      .getByMonitorAndClass(monitor.getId(), turma.getClassId())
      .map(alocacao => alocacao.getAluno().getCPF());

  const responsaveisPor = (aluno: Student) =>
    alocacaoList
      .getByClass(turma.getClassId())
      .filter(alocacao => alocacao.getAluno().getCPF() === aluno.getCPF());
  
  //antes de cada teste cria nova turma, lista de monitores, lista de alocações e serviço de alocação
  //isso garante que cada teste seja independente e não afete os outros
  beforeEach(() => {
    turma = new Class('ESS', 1, 2026, DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA);
    monitorList = new MonitorList();
    alocacaoList = new AlocacaoList();
    service = new AlocacaoService(monitorList, alocacaoList);
  });

  test('Scenario: Alocar manualmente com sucesso um aluno a um monitor', () => {
    // Given
    const fernanda = criarAluno('Fernanda', '11111111111');
    const lucas = monitorList.add(new Monitor('m1', 'Lucas', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    expect(service.getStatusAluno(turma, fernanda.getCPF())).toBe(StatusAluno.NAO_ALOCADO);

    // When
    service.alocarManualmente(turma, fernanda, lucas);

    // Then
    expect(alunosDe(lucas)).toContain(fernanda.getCPF());
    expect(monitorDe(fernanda)?.getId()).toBe(lucas.getId());
    expect(service.getStatusAluno(turma, fernanda.getCPF())).toBe(StatusAluno.ALOCADO);
  });

  test('Scenario: Tentar alocar um aluno a um monitor indisponível', () => {
    // Given
    const joao = criarAluno('João', '22222222222');
    const maria = monitorList.add(new Monitor('m2', 'Maria', 'maria@cin.ufpe.br', StatusMonitor.INDISPONIVEL));

    // When & Then
    expect(() => service.alocarManualmente(turma, joao, maria)).toThrow('O monitor não está disponível');
    expect(service.getStatusAluno(turma, joao.getCPF())).toBe(StatusAluno.NAO_ALOCADO);
    expect(alunosDe(maria)).not.toContain(joao.getCPF());
    expect(responsaveisPor(joao)).toHaveLength(0);
  });

  test('Scenario: Tentar alocar um aluno já alocado a outro monitor', () => {
    // Given
    const bruno = criarAluno('Bruno', '33333333333');
    const lucas = monitorList.add(new Monitor('m1', 'Lucas', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    const maria = monitorList.add(new Monitor('m2', 'Maria', 'maria@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    service.alocarManualmente(turma, bruno, lucas);

    // When & Then
    expect(() => service.alocarManualmente(turma, bruno, maria)).toThrow(
      'O aluno já possui um monitor alocado nesta disciplina'
    );
    expect(responsaveisPor(bruno)).toHaveLength(1);
    expect(monitorDe(bruno)?.getId()).toBe(lucas.getId());
    expect(alunosDe(maria)).not.toContain(bruno.getCPF());
  });

  test('Scenario: Remover a alocação de um aluno com sucesso', () => {
    // Given
    const fernanda = criarAluno('Fernanda', '11111111111');
    const lucas = monitorList.add(new Monitor('m1', 'Lucas', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    service.alocarManualmente(turma, fernanda, lucas);

    // When
    service.removerAlocacao(turma, fernanda.getCPF());

    // Then
    expect(service.getStatusAluno(turma, fernanda.getCPF())).toBe(StatusAluno.NAO_ALOCADO);
    expect(alunosDe(lucas)).not.toContain(fernanda.getCPF());
    expect(responsaveisPor(fernanda)).toHaveLength(0);
    expect(lucas.getStatus()).toBe(StatusMonitor.DISPONIVEL);
  });

  test('Scenario: Transferir um aluno já alocado para outro monitor', () => {
    // Given
    const bruno = criarAluno('Bruno', '33333333333');
    const lucas = monitorList.add(new Monitor('m1', 'Lucas', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    const maria = monitorList.add(new Monitor('m2', 'Maria', 'maria@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    service.alocarManualmente(turma, bruno, lucas);

    // When
    service.transferirAlocacao(turma, bruno.getCPF(), maria);

    // Then
    expect(responsaveisPor(bruno)).toHaveLength(1);
    expect(monitorDe(bruno)?.getId()).toBe(maria.getId());
    expect(alunosDe(maria)).toContain(bruno.getCPF());
    expect(alunosDe(lucas)).not.toContain(bruno.getCPF());
    expect(service.getStatusAluno(turma, bruno.getCPF())).toBe(StatusAluno.ALOCADO);
  });

  test('Scenario: Listar com sucesso todos os monitores disponíveis', () => {
    // Given
    monitorList.add(new Monitor('m1', 'Lucas', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    monitorList.add(new Monitor('m2', 'Maria', 'maria@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    monitorList.add(new Monitor('m3', 'Pedro', 'pedro@cin.ufpe.br', StatusMonitor.INDISPONIVEL));

    // When
    const disponiveis = service.consultarMonitoresDisponiveis();

    // Then
    expect(disponiveis.map(m => m.getName())).toEqual(['Lucas', 'Maria']);
  });

  test('Scenario: Alocação automática sem sobra de alunos', () => {
    // Given
    const ana = criarAluno('Ana', '11111111111');
    const bruno = criarAluno('Bruno', '22222222222');
    const lucas = monitorList.add(new Monitor('m1', 'Lucas', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    const maria = monitorList.add(new Monitor('m2', 'Maria', 'maria@cin.ufpe.br', StatusMonitor.DISPONIVEL));

    // When
    service.alocarAutomaticamente(turma, 'Alfabética');

    // Then
    expect(monitorDe(ana)?.getId()).toBe(lucas.getId());
    expect(monitorDe(bruno)?.getId()).toBe(maria.getId());
    expect(service.getStatusAluno(turma, ana.getCPF())).toBe(StatusAluno.ALOCADO);
    expect(service.getStatusAluno(turma, bruno.getCPF())).toBe(StatusAluno.ALOCADO);
  });

  test('Scenario: Alocação automática preservando alocações existentes até atingir a média', () => {
    // Given
    const pedro = criarAluno('Pedro', '11111111111');
    const fernanda = criarAluno('Fernanda', '22222222222');
    const joao = criarAluno('João', '33333333333');
    const carlos = criarAluno('Carlos', '44444444444');

    const lucas = monitorList.add(new Monitor('m1', 'Lucas', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    const maria = monitorList.add(new Monitor('m2', 'Maria', 'maria@cin.ufpe.br', StatusMonitor.DISPONIVEL));

    service.alocarManualmente(turma, pedro, lucas);
    service.alocarManualmente(turma, fernanda, maria);
    service.alocarManualmente(turma, joao, maria);

    // When
    service.alocarAutomaticamente(turma, 'Alfabética');

    // Then
    expect(monitorDe(carlos)?.getId()).toBe(lucas.getId());
    expect(monitorDe(pedro)?.getId()).toBe(lucas.getId());
    expect(alunosDe(lucas)).toHaveLength(2);
    expect(alunosDe(maria)).toHaveLength(2);
  });

  test('Scenario: Alocação automática sem retirar alunos de monitor acima da média', () => {
    // Given
    const fernanda = criarAluno('Fernanda', '22222222222');
    const joao = criarAluno('João', '33333333333');
    const carlos = criarAluno('Carlos', '44444444444');

    const lucas = monitorList.add(new Monitor('m1', 'Lucas', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    const maria = monitorList.add(new Monitor('m2', 'Maria', 'maria@cin.ufpe.br', StatusMonitor.DISPONIVEL));

    service.alocarManualmente(turma, fernanda, maria);
    service.alocarManualmente(turma, joao, maria);

    // When
    service.alocarAutomaticamente(turma, 'Alfabética');

    // Then
    expect(monitorDe(carlos)?.getId()).toBe(lucas.getId());
    expect(monitorDe(fernanda)?.getId()).toBe(maria.getId());
    expect(monitorDe(joao)?.getId()).toBe(maria.getId());
  });

  test('Scenario: Alocação automática aleatória com sobra de alunos', () => {
    // Given
    criarAluno('Ana', '11111111111');
    criarAluno('Bruno', '22222222222');
    criarAluno('Carlos', '33333333333');

    const lucas = monitorList.add(new Monitor('m1', 'Lucas', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    const maria = monitorList.add(new Monitor('m2', 'Maria', 'maria@cin.ufpe.br', StatusMonitor.DISPONIVEL));

    // When
    service.alocarAutomaticamente(turma, 'Aleatória');

    // Then
    const cargas = [alunosDe(lucas).length, alunosDe(maria).length].sort((a, b) => a - b);
    expect(cargas).toEqual([1, 2]);
  });

  test('Scenario: Alocação automática alfabética com sobra de alunos', () => {
    // Given
    criarAluno('Ana', '11111111111');
    criarAluno('Bruno', '22222222222');
    criarAluno('Carlos', '33333333333');

    const lucas = monitorList.add(new Monitor('m1', 'Lucas', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    const maria = monitorList.add(new Monitor('m2', 'Maria', 'maria@cin.ufpe.br', StatusMonitor.DISPONIVEL));

    // When
    service.alocarAutomaticamente(turma, 'Alfabética');

    // Then
    const cargas = [alunosDe(lucas).length, alunosDe(maria).length].sort((a, b) => a - b);
    expect(cargas).toEqual([1, 2]);
  });

  test('Scenario: Alocação automática com três monitores e sobra de alunos', () => {
    // Given
    criarAluno('Ana', '11111111111');
    criarAluno('Bruno', '22222222222');
    criarAluno('Carlos', '33333333333');
    criarAluno('Daniel', '44444444444');

    const lucas = monitorList.add(new Monitor('m1', 'Lucas', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    const maria = monitorList.add(new Monitor('m2', 'Maria', 'maria@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    const pedro = monitorList.add(new Monitor('m3', 'Pedro', 'pedro@cin.ufpe.br', StatusMonitor.DISPONIVEL));

    // When
    service.alocarAutomaticamente(turma, 'Aleatória');

    // Then
    const cargas = [alunosDe(lucas).length, alunosDe(maria).length, alunosDe(pedro).length].sort( 
      (a, b) => a - b //organiza do menor para o maior
    );
    expect(cargas).toEqual([1, 1, 2]); //confere o padrao final 
  });
});