export type StatusMonitor = 'Disponível' | 'Indisponível';
export type StatusAluno = 'Alocado' | 'Não Alocado';
export type TipoAlocacaoAutomatica = 'Alfabética' | 'Aleatória';

export interface Monitor {
  id: string;
  name: string;
  email: string;
  status: StatusMonitor;
}

export interface AlunoStatusResumo {
  aluno: {
    name: string;
    cpf: string;
    email: string;
  };
  status: StatusAluno;
  monitor: Monitor | null;
}

export interface AlocacaoItem {
  classId: string;
  aluno: {
    name: string;
    cpf: string;
    email: string;
  };
  monitor: Monitor;
}

export interface VisaoTurmaAlocacoes {
  classId: string;
  alocacoes: AlocacaoItem[];
  alunosStatus: AlunoStatusResumo[];
}