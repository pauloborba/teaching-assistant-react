import { Student } from '../models/Student';
import { Monitor, MonitorList } from '../models/Monitor';
import { Alocacao, AlocacaoList, StatusAluno } from '../models/Alocacao';
import { Class } from '../models/Class';

export type CriterioOrdenacao = 'Alfabética' | 'Aleatória';

export interface EstrategiaOrdenacao {  //Strategy: o professor pode escolher entre duas estratégias de ordenação
  ordenar(alunos: Student[]): Student[];
}

export class OrdenacaoAlfabetica implements EstrategiaOrdenacao {
  ordenar(alunos: Student[]): Student[] {
    return [...alunos].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }
}

export class OrdenacaoAleatoria implements EstrategiaOrdenacao {
  ordenar(alunos: Student[]): Student[] {
    const copia = [...alunos];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }
}

export class AlocacaoAutomaticaFactory {
  private static obterEstrategia(ordem: CriterioOrdenacao): EstrategiaOrdenacao {
    if (ordem === 'Alfabética') return new OrdenacaoAlfabetica();
    if (ordem === 'Aleatória') return new OrdenacaoAleatoria();
    throw new Error('Critério de ordenação inválido');
  }

  static criar(
    turma: Class,
    alunosNaoAlocados: Student[],
    monitoresDisponiveis: Monitor[],
    alocacoesExistentes: Alocacao[],
    ordem: CriterioOrdenacao
  ): Alocacao[] {
    if (monitoresDisponiveis.length === 0) {
      throw new Error('Não há monitores disponíveis');
    }

    const estrategia = this.obterEstrategia(ordem);
    const filaAlunos = estrategia.ordenar(alunosNaoAlocados); 
    const classId = turma.getClassId();

    const contagem = new Map<string, number>(); //Conta quantos alunos cada monitor já tem alocados na turma
    monitoresDisponiveis.forEach(m => {
      const atuais = alocacoesExistentes.filter(a => a.getMonitor().getId() === m.getId()).length;
      contagem.set(m.getId(), atuais);
    });

    const totalAlunosTurma = turma.getEnrolledStudents().length; // 4 aluos
    const mediaInteira = Math.floor(totalAlunosTurma / monitoresDisponiveis.length); // 4 / 2 = 2

    const novasAlocacoes: Alocacao[] = [];

    for (const aluno of filaAlunos) {
      let menorCarga = Infinity; //descobre qual é a menor carga de alunos entre os monitores disponíveis
      monitoresDisponiveis.forEach(m => {
        const c = contagem.get(m.getId()) ?? 0;
        if (c < menorCarga) menorCarga = c;
      });

      const candidatos = monitoresDisponiveis.filter(
        m => (contagem.get(m.getId()) ?? 0) === menorCarga
      );

      const monitorEscolhido =
        menorCarga < mediaInteira // ainda estamos abaixo da média, então escolhe o primeiro monitor com menor carga
          ? candidatos[0]
          : candidatos[Math.floor(Math.random() * candidatos.length)]; // se já atingimos a média, escolhe aleatoriamente entre os monitores com menor carga

      novasAlocacoes.push(new Alocacao(classId, aluno, monitorEscolhido));
      contagem.set(monitorEscolhido.getId(), menorCarga + 1);
    }

    return novasAlocacoes;
  }
}

export class AlocacaoService {
  constructor(
    private monitorList: MonitorList,
    private alocacaoList: AlocacaoList
  ) {}

  consultarMonitoresDisponiveis(): Monitor[] {
    return this.monitorList.getDisponiveis();
  }

  getStatusAluno(turma: Class, studentCPF: string): StatusAluno {
    const alocacao = this.alocacaoList.findByAlunoAndClass(studentCPF, turma.getClassId());// consulta se o aluno já possui um monitor alocado na turma
    return alocacao ? StatusAluno.ALOCADO : StatusAluno.NAO_ALOCADO;
  }

  alocarManualmente(turma: Class, aluno: Student, monitor: Monitor): Alocacao {// verifica 3 pre-condicoes: 
    const enrollment = turma.findEnrollmentByStudentCPF(aluno.getCPF());//1) aluno está matriculado na turma
    if (!enrollment) {
      throw new Error('Aluno não está matriculado nesta turma');
    }

    if (!monitor.isDisponivel()) {// 2) monitor está disponível
      throw new Error('O monitor não está disponível');
    }

    const jaAlocado = this.alocacaoList.findByAlunoAndClass(// 3) aluno não possui monitor alocado na turma
      aluno.getCPF(),
      turma.getClassId()
    );
    if (jaAlocado) {
      throw new Error('O aluno já possui um monitor alocado nesta disciplina');
    }

    const alocacao = new Alocacao(turma.getClassId(), aluno, monitor);
    return this.alocacaoList.add(alocacao);
  }

  removerAlocacao(turma: Class, studentCPF: string): boolean {
    const removida = this.alocacaoList.remove(studentCPF, turma.getClassId());
    if (!removida) {
      throw new Error('Alocação não encontrada');
    }
    return true;
  }

  transferirAlocacao(turma: Class, studentCPF: string, novoMonitor: Monitor): Alocacao {
    const alocacao = this.alocacaoList.findByAlunoAndClass(
      studentCPF,
      turma.getClassId()
    );
    if (!alocacao) {
      throw new Error('Aluno não possui alocação nesta disciplina');
    }

    if (!novoMonitor.isDisponivel()) {
      throw new Error('O monitor não está disponível');
    }

    alocacao.setMonitor(novoMonitor);
    return alocacao;
  }

  alocarAutomaticamente(turma: Class, criterio: CriterioOrdenacao): Alocacao[] {
    //Primeiro verifica estado atual(monitor disponível e vinculos ja existentes)
    const monitoresDisponiveis = this.monitorList.getDisponiveis();
    const classId = turma.getClassId();
    const alocacoesExistentes = this.alocacaoList.getByClass(classId);

    //filtra apenas a alunos Nao Alocados 
    const alunosNaoAlocados = turma
      .getEnrolledStudents()
      .filter(aluno => !this.alocacaoList.findByAlunoAndClass(aluno.getCPF(), classId));

    //Chama a factory para criar as novas alocações
    const novasAlocacoes = AlocacaoAutomaticaFactory.criar(
      turma,
      alunosNaoAlocados,
      monitoresDisponiveis,
      alocacoesExistentes,
      criterio
    );

    //salva as novas alocações na lista de alocações
    novasAlocacoes.forEach(alocacao => this.alocacaoList.add(alocacao));

    return novasAlocacoes;
  }
}