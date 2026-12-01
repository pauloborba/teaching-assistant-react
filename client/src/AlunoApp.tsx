import React, { useState, useEffect, useCallback } from 'react';
import { Student } from './types/Student';
import { RoteiroDoAluno, RoteiroParaResponder } from './types/RoteiroDoAluno';
import RoteiroAlunoService from './services/RoteiroAlunoService';
import LoginAluno from './components/LoginAluno';
import RoteirosAluno from './components/RoteirosAluno';
import ResponderRoteiro from './components/ResponderRoteiro';
import './App.css';

type AlunoTabType = 'roteiros';

const ALUNO_STORAGE_KEY = 'teaching-assistant:aluno';

const lerAlunoSalvo = (): Student | null => {
  try {
    const salvo = sessionStorage.getItem(ALUNO_STORAGE_KEY);
    return salvo ? (JSON.parse(salvo) as Student) : null;
  } catch {
    return null;
  }
};


const AlunoApp: React.FC = () => {
  const [aluno, setAluno] = useState<Student | null>(lerAlunoSalvo);
  const [roteiros, setRoteiros] = useState<RoteiroDoAluno[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [activeTab, setActiveTab] = useState<AlunoTabType>('roteiros');
  const [roteiroAberto, setRoteiroAberto] = useState<RoteiroParaResponder | null>(null);
  const [sucesso, setSucesso] = useState<string>('');

  const loadRoteiros = useCallback(async (cpf: string) => {
    try {
      setLoading(true);
      setError('');
      const roteirosData = await RoteiroAlunoService.getRoteirosDoAluno(cpf);
      setRoteiros(roteirosData);
    } catch (err) {
      setError('Não foi possível carregar os roteiros. Tente novamente.');
      console.error('Error loading roteiros:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (aluno) {
      loadRoteiros(aluno.cpf);
    }
  }, [aluno, loadRoteiros]);

  // Abre a página "Responder Roteiro"; erros (prazo encerrado, fora da turma...) ficam em "Meus Roteiros"
  const handleAbrirRoteiro = async (roteiroId: string) => {
    if (!aluno) return;
    try {
      setError('');
      setSucesso('');
      const dados = await RoteiroAlunoService.abrirRoteiro(aluno.cpf, roteiroId);
      setRoteiroAberto(dados);
    } catch (err) {
      // Recarrega antes de mostrar o erro: loadRoteiros limpa a mensagem ao começar
      loadRoteiros(aluno.cpf); // a situação pode ter mudado (ex.: envio automático no prazo)
      setError((err as Error).message);
    }
  };

  // Roteiro enviado: volta para "Meus Roteiros" com a mensagem de sucesso
  const handleRoteiroConcluido = () => {
    setRoteiroAberto(null);
    setSucesso('Roteiro respondido com sucesso!');
    if (aluno) loadRoteiros(aluno.cpf);
  };

  // O prazo acabou enquanto o aluno respondia: o servidor enviou o roteiro automaticamente
  const handlePrazoEncerrado = (mensagem: string) => {
    setRoteiroAberto(null);
    if (aluno) loadRoteiros(aluno.cpf); // antes de mostrar o erro: loadRoteiros limpa a mensagem ao começar
    setError(`${mensagem} As respostas gravadas até agora foram enviadas.`);
  };

  const handleVoltarParaRoteiros = () => {
    setRoteiroAberto(null);
    if (aluno) loadRoteiros(aluno.cpf);
  };

  const handleLogin = (alunoIdentificado: Student) => {
    try {
      sessionStorage.setItem(ALUNO_STORAGE_KEY, JSON.stringify(alunoIdentificado));
    } catch {
      // Sem sessionStorage o aluno só precisa se identificar de novo ao recarregar
    }
    setAluno(alunoIdentificado);
  };

  const handleLogout = () => {
    try {
      sessionStorage.removeItem(ALUNO_STORAGE_KEY);
    } catch {
      // Nada a fazer
    }
    setAluno(null);
    setRoteiros([]);
    setRoteiroAberto(null);
    setSucesso('');
    setError('');
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>Teaching Assistant</h1>
        <p>Área do aluno</p>
      </header>

      <main className="App-main">
        {!aluno ? (
          <LoginAluno onLogin={handleLogin} />
        ) : (
          <>
            <div className="aluno-bar" data-testid="aluno-bar">
              <div className="aluno-bar-info">
                <span className="aluno-bar-nome">{aluno.name}</span>
                <span className="aluno-bar-detalhe">{aluno.cpf} · {aluno.email}</span>
              </div>
              <button type="button" onClick={handleLogout} data-testid="logout-button">
                Sair
              </button>
            </div>

            {error && (
              <div className="error-message" data-testid="aluno-erro">
                <strong>Erro:</strong> {error}
              </div>
            )}

            {roteiroAberto ? (
              <ResponderRoteiro
                cpf={aluno.cpf}
                dados={roteiroAberto}
                onVoltar={handleVoltarParaRoteiros}
                onConcluido={handleRoteiroConcluido}
                onPrazoEncerrado={handlePrazoEncerrado}
              />
            ) : (
            <>
            {sucesso && (
              <div className="success-message" data-testid="aluno-sucesso">
                {sucesso}
              </div>
            )}

            {/* Tab Navigation */}
            <div className="tab-navigation">
              <button
                className={`tab-button ${activeTab === 'roteiros' ? 'active' : ''}`}
                onClick={() => setActiveTab('roteiros')}
                data-testid="roteiros-tab"
              >
                Meus Roteiros
              </button>
            </div>

            {/* Tab Content */}
            <div className="tab-content">
              {activeTab === 'roteiros' && (
                <RoteirosAluno roteiros={roteiros} loading={loading} onAbrir={handleAbrirRoteiro} />
              )}
            </div>
            </>
            )}
          </>
        )}
      </main>
    </div>
  );
};

export default AlunoApp;