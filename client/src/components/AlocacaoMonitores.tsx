import React, { useState, useEffect, useCallback } from 'react';
import { Class, getClassId } from '../types/Class';
import {
  AlunoStatusResumo,
  Monitor,
  TipoAlocacaoAutomatica,
} from '../types/Alocacao';
import AlocacaoService from '../services/AlocacaoService';
import './AlocacaoMonitores.css';

interface AlocacaoMonitoresProps {
  classes: Class[];
  onError: (message: string) => void;
}

const getAlunoInfo = (item: AlunoStatusResumo): { cpf: string; name: string } => {
  const raw = item as any;
  const alunoObj = raw?.student ?? raw?.aluno;
  return {
    cpf: alunoObj?.cpf ?? '',
    name: alunoObj?.name ?? '',
  };
};

const AlocacaoMonitores: React.FC<AlocacaoMonitoresProps> = ({ classes, onError }) => {
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [monitores, setMonitores] = useState<Monitor[]>([]);
  const [apenasDisponiveis, setApenasDisponiveis] = useState<boolean>(false);
  const [alunosStatus, setAlunosStatus] = useState<AlunoStatusResumo[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Formulário de alocação manual
  const [selectedStudentCPF, setSelectedStudentCPF] = useState<string>('');
  const [selectedMonitorId, setSelectedMonitorId] = useState<string>('');

  // Alocação automática
  const [criterioAuto, setCriterioAuto] = useState<TipoAlocacaoAutomatica>('Alfabética');

  // Transferência inline
  const [transferindoCPF, setTransferindoCPF] = useState<string | null>(null);
  const [novoMonitorId, setNovoMonitorId] = useState<string>('');

  // Feedback local na tela (sucesso ou erro de regra de negócio)
  const [feedback, setFeedback] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);

  // Seleciona a primeira turma automaticamente quando carregadas
  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      const primeira = classes[0];
      setSelectedClassId(primeira.id || getClassId(primeira));
    }
  }, [classes, selectedClassId]);

  const carregarMonitores = useCallback(async () => {
    try {
      const lista = await AlocacaoService.listarMonitores(apenasDisponiveis);
      setMonitores(Array.isArray(lista) ? lista : []);
    } catch (err: any) {
      onError(err.message || 'Erro ao carregar monitores');
    }
  }, [apenasDisponiveis, onError]);

  const carregarAlocacoes = useCallback(async () => {
    if (!selectedClassId) {
      setAlunosStatus([]);
      return;
    }
    try {
      setLoading(true);
      const visao = await AlocacaoService.listarAlocacoesDaTurma(selectedClassId);
      const lista = Array.isArray(visao?.alunosStatus) ? visao.alunosStatus : [];
      setAlunosStatus(
        lista.filter((item: any) => item && (item.student || item.aluno))
      );
    } catch (err: any) {
      onError(err.message || 'Erro ao carregar alocações');
    } finally {
      setLoading(false);
    }
  }, [selectedClassId, onError]);

  useEffect(() => {
    carregarMonitores();
  }, [carregarMonitores]);

  useEffect(() => {
    carregarAlocacoes();
  }, [carregarAlocacoes]);

  const handleAlocarManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassId || !selectedStudentCPF || !selectedMonitorId) return;

    setFeedback(null);
    onError('');

    try {
      await AlocacaoService.alocarManualmente(selectedClassId, selectedStudentCPF, selectedMonitorId);
      setFeedback({ tipo: 'sucesso', texto: 'Aluno alocado com sucesso!' });
      setSelectedStudentCPF('');
      setSelectedMonitorId('');
      await carregarAlocacoes();
    } catch (err: any) {
      setFeedback({ tipo: 'erro', texto: err.message });
    }
  };

  const handleAlocarAutomatico = async () => {
    if (!selectedClassId) return;

    setFeedback(null);
    onError('');

    try {
      const criadas = await AlocacaoService.alocarAutomaticamente(selectedClassId, criterioAuto);
      setFeedback({
        tipo: 'sucesso',
        texto: `Alocação automática (${criterioAuto}) concluída: ${criadas.length} aluno(s) alocado(s).`,
      });
      await carregarAlocacoes();
    } catch (err: any) {
      setFeedback({ tipo: 'erro', texto: err.message });
    }
  };

  const handleRemover = async (cpf: string) => {
    if (!selectedClassId) return;

    setFeedback(null);
    onError('');

    try {
      await AlocacaoService.removerAlocacao(selectedClassId, cpf);
      setFeedback({ tipo: 'sucesso', texto: 'Alocação removida com sucesso.' });
      await carregarAlocacoes();
    } catch (err: any) {
      setFeedback({ tipo: 'erro', texto: err.message });
    }
  };

  const handleConfirmarTransferencia = async (cpf: string) => {
    if (!selectedClassId || !novoMonitorId) return;

    setFeedback(null);
    onError('');

    try {
      await AlocacaoService.transferirAlocacao(selectedClassId, cpf, novoMonitorId);
      setTransferindoCPF(null);
      setNovoMonitorId('');
      setFeedback({ tipo: 'sucesso', texto: 'Aluno transferido com sucesso!' });
      await carregarAlocacoes();
    } catch (err: any) {
      setFeedback({ tipo: 'erro', texto: err.message });
    }
  };

  const contarAlunosPorMonitor = (monitorId: string) =>
    alunosStatus.filter(item => item.monitor?.id === monitorId).length;

  return (
    <div className="alocacao-container" data-testid="alocacao-section">
      <h2>Alocação de Alunos a Monitores</h2>

      {/* Seleção de turma (mesmo padrão do filtro de turma da aba Students) */}
      <div className="class-selection">
        <label htmlFor="alocacao-class-select">Turma:</label>
        <select
          id="alocacao-class-select"
          data-testid="alocacao-class-select"
          className="class-selector"
          value={selectedClassId}
          onChange={(e) => {
            setSelectedClassId(e.target.value);
            setFeedback(null);
          }}
        >
          <option value="">Selecione uma turma</option>
          {classes.map((c) => {
            const id = c.id || getClassId(c);
            return (
              <option key={id} value={id}>
                {c.topic} ({c.year}/{c.semester})
              </option>
            );
          })}
        </select>
      </div>

      {/* Feedback: erro usa a faixa do App (error-message); sucesso usa success-message */}
      {feedback && (
        <div
          className={feedback.tipo === 'erro' ? 'error-message' : 'success-message'}
          data-testid="alocacao-feedback"
        >
          {feedback.texto}
        </div>
      )}

      {/* Consulta de monitores */}
      <div className="students-list alocacao-section">
        <h2>Monitores da Disciplina</h2>
        <div className="alocacao-toolbar">
          <label>
            <input
              type="checkbox"
              data-testid="filtro-monitores-disponiveis"
              checked={apenasDisponiveis}
              onChange={(e) => setApenasDisponiveis(e.target.checked)}
            />
            Mostrar apenas disponíveis
          </label>
        </div>
        <div className="table-container">
          <table data-testid="monitores-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>E-mail</th>
                <th>Status</th>
                <th>Alunos Alocados na Turma</th>
              </tr>
            </thead>
            <tbody>
              {monitores.map((m) => (
                <tr key={m.id} data-testid={`monitor-row-${m.name}`}>
                  <td data-testid="monitor-name">{m.name}</td>
                  <td>{m.email}</td>
                  <td data-testid="monitor-status">{m.status}</td>
                  <td data-testid="monitor-count">{contarAlunosPorMonitor(m.id)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Alocação manual e automática: mesmos cartões e botões do formulário de alunos */}
      {selectedClassId && (
        <div className="alocacao-grid">
          <form
            onSubmit={handleAlocarManual}
            className="student-form"
            data-testid="form-alocacao-manual"
          >
            <h2>Alocação Manual</h2>

            <div className="form-group">
              <label htmlFor="select-aluno-manual">Aluno:</label>
              <select
                id="select-aluno-manual"
                data-testid="select-aluno-manual"
                className="class-selector"
                value={selectedStudentCPF}
                onChange={(e) => setSelectedStudentCPF(e.target.value)}
              >
                <option value="">Selecione um aluno</option>
                {alunosStatus.map((item) => {
                  const { cpf, name } = getAlunoInfo(item);
                  return (
                    <option key={cpf} value={cpf}>
                      {name} ({item.status})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="select-monitor-manual">Monitor:</label>
              <select
                id="select-monitor-manual"
                data-testid="select-monitor-manual"
                className="class-selector"
                value={selectedMonitorId}
                onChange={(e) => setSelectedMonitorId(e.target.value)}
              >
                <option value="">Selecione um monitor</option>
                {monitores.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.status})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-buttons">
              <button
                type="submit"
                data-testid="btn-alocar-manual"
                disabled={!selectedStudentCPF || !selectedMonitorId}
              >
                Alocar Manualmente
              </button>
            </div>
          </form>

          <form
            className="student-form"
            data-testid="box-alocacao-automatica"
            onSubmit={(e) => {
              e.preventDefault();
              handleAlocarAutomatico();
            }}
          >
            <h2>Alocação Automática</h2>

            <div className="form-group">
              <label htmlFor="select-criterio-auto">Critério de distribuição:</label>
              <select
                id="select-criterio-auto"
                data-testid="select-criterio-auto"
                className="class-selector"
                value={criterioAuto}
                onChange={(e) => setCriterioAuto(e.target.value as TipoAlocacaoAutomatica)}
              >
                <option value="Alfabética">Alfabética</option>
                <option value="Aleatória">Aleatória</option>
              </select>
            </div>

            <div className="form-buttons">
              <button type="submit" data-testid="btn-alocar-automatica">
                Executar Alocação Automática
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Alunos da turma e seus monitores */}
      {selectedClassId && (
        <div className="students-list">
          <h2>Alunos Matriculados e Monitores Responsáveis ({alunosStatus.length})</h2>
          {loading ? (
            <div className="loading">Carregando alocações...</div>
          ) : alunosStatus.length === 0 ? (
            <div className="no-students">Nenhum aluno matriculado nesta turma.</div>
          ) : (
            <div className="table-container">
              <table data-testid="alocacoes-table">
                <thead>
                  <tr>
                    <th>Aluno</th>
                    <th>CPF</th>
                    <th>Status</th>
                    <th>Monitor Responsável</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {alunosStatus.map((item) => {
                    const { cpf, name } = getAlunoInfo(item);
                    return (
                      <tr key={cpf} data-testid={`alocacao-row-${name}`}>
                        <td data-testid="alocacao-aluno-nome">{name}</td>
                        <td>{cpf}</td>
                        <td data-testid="alocacao-status">{item.status}</td>
                        <td data-testid="alocacao-monitor-nome">
                          {item.monitor ? item.monitor.name : '-'}
                        </td>
                        <td>
                          {item.status === 'Alocado' && (
                            <div className="alocacao-actions">
                              {transferindoCPF === cpf ? (
                                <>
                                  <select
                                    className="class-selector"
                                    data-testid={`select-transferir-${name}`}
                                    value={novoMonitorId}
                                    onChange={(e) => setNovoMonitorId(e.target.value)}
                                  >
                                    <option value="">Novo monitor...</option>
                                    {monitores
                                      .filter((m) => m.id !== item.monitor?.id)
                                      .map((m) => (
                                        <option key={m.id} value={m.id}>
                                          {m.name} ({m.status})
                                        </option>
                                      ))}
                                  </select>
                                  <button
                                    type="button"
                                    className="edit-btn"
                                    data-testid={`btn-confirmar-transferencia-${name}`}
                                    onClick={() => handleConfirmarTransferencia(cpf)}
                                    disabled={!novoMonitorId}
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    className="cancel-btn"
                                    onClick={() => {
                                      setTransferindoCPF(null);
                                      setNovoMonitorId('');
                                    }}
                                  >
                                    Cancelar
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className="edit-btn"
                                    data-testid={`btn-transferir-${name}`}
                                    onClick={() => {
                                      setTransferindoCPF(cpf);
                                      setNovoMonitorId('');
                                    }}
                                    title="Transferir aluno para outro monitor"
                                  >
                                    Transferir
                                  </button>
                                  <button
                                    type="button"
                                    className="delete-btn"
                                    data-testid={`btn-remover-alocacao-${name}`}
                                    onClick={() => handleRemover(cpf)}
                                    title="Remover alocação"
                                  >
                                    Remover
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AlocacaoMonitores;