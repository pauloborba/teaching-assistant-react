import { Student } from './Student';
import { Monitor } from './Monitor';

export enum StatusAluno {
  ALOCADO = 'Alocado',
  NAO_ALOCADO = 'Não Alocado'
}

export class Alocacao {
  constructor(
    private classId: string, // identificador da turma 
    private aluno: Student,
    private monitor: Monitor
  ) {}

  getClassId(): string {
    return this.classId;
  }

  getAluno(): Student {
    return this.aluno;
  }

  getMonitor(): Monitor {
    return this.monitor;
  }

  setMonitor(monitor: Monitor): void {// usado quando o professor transfere um aluno de um monitor para outro
    this.monitor = monitor;
  }

  toJSON() {
    return {
      classId: this.classId,
      aluno: this.aluno.toJSON(),
      monitor: this.monitor.toJSON(),
      statusAluno: StatusAluno.ALOCADO
    };
  }
}

export class AlocacaoList {
  private alocacoes: Alocacao[] = [];

  add(alocacao: Alocacao): Alocacao {
    const existente = this.findByAlunoAndClass(  // aluno ja tem monitor alocado na mesma disciplina?
      alocacao.getAluno().getCPF(),
      alocacao.getClassId()
    );
    if (existente) {
      throw new Error('O aluno já possui um monitor alocado nesta disciplina');
    }
    this.alocacoes.push(alocacao);
    return alocacao;
  }

  remove(studentCPF: string, classId: string): boolean {
    const cleanCPF = studentCPF.replace(/[.-]/g, '');
    const index = this.alocacoes.findIndex( //findIndex encontra a posição no array 
      a => a.getAluno().getCPF() === cleanCPF && a.getClassId() === classId 
    );
    if (index === -1) return false;
    this.alocacoes.splice(index, 1);
    return true;
  }

  findByAlunoAndClass(studentCPF: string, classId: string): Alocacao | undefined {// retorna a alocação de um aluno em uma turma específica
    const cleanCPF = studentCPF.replace(/[.-]/g, '');
    return this.alocacoes.find(
      a => a.getAluno().getCPF() === cleanCPF && a.getClassId() === classId
    );
  }

  getByClass(classId: string): Alocacao[] {
    return this.alocacoes.filter(a => a.getClassId() === classId);
  }

  getByMonitorAndClass(monitorId: string, classId: string): Alocacao[] { // retorna todas as alocações de um monitor em uma turma específica
    return this.alocacoes.filter(
      a => a.getMonitor().getId() === monitorId && a.getClassId() === classId
    );
  }

  getAll(): Alocacao[] {
    return [...this.alocacoes];
  }
}