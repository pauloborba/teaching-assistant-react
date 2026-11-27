import React, { useEffect, useRef, useState } from 'react';
import { RoteiroParaResponder, TipoQuestao } from '../types/RoteiroDoAluno';
import RoteiroAlunoService from '../services/RoteiroAlunoService';

interface ResponderRoteiroProps {
  cpf: string;
  dados: RoteiroParaResponder;
  onVoltar: () => void; // volta para "Meus Roteiros"
}

const TIPO_LABEL: Record<TipoQuestao, string> = {
  texto: 'Resposta em texto',
  multipla: 'Múltipla escolha',
  imagem: 'Imagem',
};

const formatarData = (iso: string): string => {
  const data = new Date(iso);
  return `${data.toLocaleDateString('pt-BR')} ${data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};

// Segundos no formato mm:ss
const formatarTempo = (segundos: number): string =>
  `${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;

// Página "Responder Roteiro": abre na próxima questão pendente do aluno
const ResponderRoteiro: React.FC<ResponderRoteiroProps> = ({ cpf, dados, onVoltar }) => {
  const { roteiro, questoes } = dados;

  const [progresso, setProgresso] = useState(dados.progresso);
  const [indiceAtual, setIndiceAtual] = useState<number>(
    Math.max(0, questoes.findIndex(q => q.id === dados.proximaQuestaoId))
  );
  const [valor, setValor] = useState<string>('');
  const [segundos, setSegundos] = useState<number>(0);
  const [enviando, setEnviando] = useState<boolean>(false);
  const [erro, setErro] = useState<string>('');

  // Instante em que o aluno chegou à questão atual (base do tempo gravado)
  const inicioRef = useRef<number>(Date.now());

  const questao = questoes[indiceAtual];
  const respostaAtual = progresso.respostas.find(r => r.questaoId === questao?.id);

  // Ao trocar de questão: reinicia o cronômetro e carrega a resposta já dada, se houver
  useEffect(() => {
    inicioRef.current = Date.now();
    setSegundos(0);
    setErro('');
    setValor(progresso.respostas.find(r => r.questaoId === questoes[indiceAtual]?.id)?.valor ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indiceAtual]);

  // Atualiza o tempo exibido a cada segundo
  useEffect(() => {
    const intervalo = setInterval(() => {
      setSegundos(Math.floor((Date.now() - inicioRef.current) / 1000));
    }, 1000);
    return () => clearInterval(intervalo);
  }, []);

  const handleEnviarResposta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questao) return;
    if (!valor.trim()) {
      setErro('Escreva a resposta antes de enviar.');
      return;
    }

    const tempo = Math.round((Date.now() - inicioRef.current) / 1000);
    try {
      setEnviando(true);
      setErro('');
      const resultado = await RoteiroAlunoService.salvarQuestao(cpf, roteiro.id, questao.id, tempo, valor);
      setProgresso(resultado.progresso);

      // Avança para a próxima questão pendente
      const proximoIndice = questoes.findIndex(q => q.id === resultado.proximaQuestaoId);
      if (proximoIndice >= 0 && proximoIndice !== indiceAtual) {
        setIndiceAtual(proximoIndice);
      } else {
        inicioRef.current = Date.now(); // permanece na questão: o tempo volta a contar do zero
        setSegundos(0);
      }
    } catch (err) {
      setErro((err as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="responder-roteiro" data-testid="responder-roteiro">
      <div className="responder-roteiro-header">
        <div>
          <h2>{roteiro.titulo}</h2>
          <p className="responder-roteiro-detalhe">
            {roteiro.turma} · Prazo: {formatarData(roteiro.prazoEntrega)}
          </p>
        </div>
        <button type="button" onClick={onVoltar} data-testid="voltar-meus-roteiros">
          Voltar para Meus Roteiros
        </button>
      </div>

      {!questao ? (
        <div className="no-roteiros">Este roteiro não tem questões.</div>
      ) : (
        <form className="questao-atual" onSubmit={handleEnviarResposta} data-testid="questao-atual">
          <div className="questao-atual-topo">
            <span className="questao-numero" data-testid="questao-numero">
              Questão {indiceAtual + 1} de {questoes.length}
            </span>
            <span className="questao-tempo" data-testid="questao-tempo">
              Tempo nesta questão: {formatarTempo(segundos)}
            </span>
            <span className="questao-tipo">{TIPO_LABEL[questao.tipo]}</span>
          </div>

          <h3 className="questao-titulo">{questao.titulo}</h3>
          <p className="questao-enunciado" data-testid="questao-enunciado">{questao.enunciado}</p>

          {questao.tipo === 'multipla' && questao.alternativas && (
            <ul className="questao-alternativas">
              {questao.alternativas.map(alternativa => (
                <li key={alternativa.id}>
                  <strong>{alternativa.id})</strong> {alternativa.texto}
                </li>
              ))}
            </ul>
          )}

          {questao.tipo === 'texto' && (
            <div className="form-group questao-resposta">
              <label htmlFor="resposta-texto">Sua resposta:</label>
              <textarea
                id="resposta-texto"
                rows={6}
                value={valor}
                onChange={e => { setValor(e.target.value); setErro(''); }}
                data-testid="resposta-texto"
              />
            </div>
          )}

          {respostaAtual?.status === 'respondida' && (
            <p className="questao-ja-respondida">Você já respondeu esta questão. Enviar de novo substitui a resposta.</p>
          )}

          {erro && (
            <div className="error-message" data-testid="responder-erro">
              {erro}
            </div>
          )}

          {questao.tipo === 'texto' && (
            <div className="form-buttons">
              <button type="submit" disabled={enviando} data-testid="enviar-resposta">
                {enviando ? 'Enviando...' : 'Enviar resposta'}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
};

export default ResponderRoteiro;
