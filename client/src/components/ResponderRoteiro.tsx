import React, { useEffect, useRef, useState } from 'react';
import { RoteiroParaResponder, TipoQuestao } from '../types/RoteiroDoAluno';
import RoteiroAlunoService, { ErroDoRoteiro } from '../services/RoteiroAlunoService';

interface ResponderRoteiroProps {
  cpf: string;
  dados: RoteiroParaResponder;
  onVoltar: () => void; // volta para "Meus Roteiros"
  onConcluido: () => void; // roteiro enviado com sucesso
  onPrazoEncerrado: (mensagem: string) => void; // o prazo acabou enquanto o aluno respondia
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

type EstadoQuestao = 'atual' | 'respondida' | 'vista' | 'nao_vista';

const ESTADO_LABEL: Record<EstadoQuestao, string> = {
  atual: 'Questão atual',
  respondida: 'Respondida',
  vista: 'Vista e não respondida',
  nao_vista: 'Ainda não vista',
};

const TIPOS_DE_IMAGEM = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const TAMANHO_MAXIMO_IMAGEM = 5 * 1024 * 1024; // 5 MB

// Página "Responder Roteiro": abre na próxima questão pendente do aluno
const ResponderRoteiro: React.FC<ResponderRoteiroProps> = ({ cpf, dados, onVoltar, onConcluido, onPrazoEncerrado }) => {
  const { roteiro, questoes } = dados;

  const [progresso, setProgresso] = useState(dados.progresso);
  const [indiceAtual, setIndiceAtual] = useState<number>(
    Math.max(0, questoes.findIndex(q => q.id === dados.proximaQuestaoId))
  );
  const [valor, setValor] = useState<string>('');
  const [imagem, setImagem] = useState<File | null>(null); // imagem escolhida e ainda não gravada
  const [previaImagem, setPreviaImagem] = useState<string>('');
  const [enviando, setEnviando] = useState<boolean>(false);
  const [erro, setErro] = useState<string>('');

  // Instante em que o aluno chegou à questão atual (base do tempo gravado)
  const inicioRef = useRef<number>(Date.now());
  // Vira true quando o servidor avisa que o prazo acabou (a página já foi fechada)
  const prazoEncerradoRef = useRef<boolean>(false);

  // Trata um erro da API: prazo encerrado leva de volta a "Meus Roteiros"; os demais ficam na página
  const tratarErro = (err: unknown) => {
    const erroDoRoteiro = err as ErroDoRoteiro;
    if (erroDoRoteiro.prazoEncerrado) {
      prazoEncerradoRef.current = true;
      onPrazoEncerrado(erroDoRoteiro.message);
    } else {
      setErro(erroDoRoteiro.message);
    }
  };

  const questao = questoes[indiceAtual];

  // Ao trocar de questão: reinicia a contagem do tempo (não exibida ao aluno)
  // e carrega a resposta já dada, se houver
  useEffect(() => {
    inicioRef.current = Date.now();
    setErro('');
    setValor(progresso.respostas.find(r => r.questaoId === questoes[indiceAtual]?.id)?.valor ?? '');
    setImagem(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indiceAtual]);

  // Prévia da imagem escolhida (liberada ao trocar de imagem ou sair da página)
  useEffect(() => {
    if (!imagem) {
      setPreviaImagem('');
      return;
    }
    const url = URL.createObjectURL(imagem);
    setPreviaImagem(url);
    return () => URL.revokeObjectURL(url);
  }, [imagem]);

  const handleEscolherImagem = (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0] ?? null;
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!arquivo) return;
    if (!TIPOS_DE_IMAGEM.includes(arquivo.type)) {
      setErro('Envie uma imagem PNG, JPG, GIF ou WEBP.');
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO_IMAGEM) {
      setErro('A imagem deve ter no máximo 5 MB.');
      return;
    }
    setErro('');
    setImagem(arquivo);
  };

  // Estado de cada questão no mini gráfico
  const estadoDa = (indice: number): EstadoQuestao => {
    if (indice === indiceAtual) return 'atual';
    const resposta = progresso.respostas.find(r => r.questaoId === questoes[indice].id);
    if (!resposta) return 'nao_vista';
    return resposta.status === 'respondida' ? 'respondida' : 'vista';
  };

  // Antes de sair da questão atual, grava o tempo gasto nela e o rascunho da resposta:
  // o texto escrito, a alternativa marcada ou a imagem escolhida passa a ser a resposta.
  // Com o campo vazio, só o tempo é gravado (a resposta anterior, se houver, é mantida).
  // Devolve false se não foi possível gravar (ex.: prazo encerrado).
  const gravarQuestaoAtual = async (): Promise<boolean> => {
    if (!questao) return true;
    const tempo = Math.round((Date.now() - inicioRef.current) / 1000);
    const rascunho = (questao.tipo === 'texto' || questao.tipo === 'multipla') && valor.trim() ? valor : undefined;
    try {
      setEnviando(true);
      setErro('');
      const resultado =
        questao.tipo === 'imagem' && imagem
          ? await RoteiroAlunoService.salvarImagem(cpf, roteiro.id, questao.id, tempo, imagem)
          : await RoteiroAlunoService.salvarQuestao(cpf, roteiro.id, questao.id, tempo, rascunho);
      setProgresso(resultado.progresso);
      setImagem(null);
      return true;
    } catch (err) {
      tratarErro(err);
      return false;
    } finally {
      setEnviando(false);
    }
  };

  // Vai para outra questão (botões anterior/próxima ou mini gráfico)
  const irPara = async (novoIndice: number) => {
    if (enviando || novoIndice === indiceAtual || novoIndice < 0 || novoIndice >= questoes.length) return;
    if (await gravarQuestaoAtual()) {
      setIndiceAtual(novoIndice);
    }
  };

  // "Confirmar envio" só fica habilitado na última questão pendente: todas as outras
  // já respondidas e a atual com resposta (gravada ou ainda no campo)
  const estaRespondida = (questaoId: string) =>
    progresso.respostas.some(r => r.questaoId === questaoId && r.status === 'respondida');
  const outrasRespondidas = !!questao && questoes.every(q => q.id === questao.id || estaRespondida(q.id));
  const atualTemResposta =
    !!questao &&
    (((questao.tipo === 'texto' || questao.tipo === 'multipla') && valor.trim().length > 0) ||
      (questao.tipo === 'imagem' && imagem !== null) ||
      estaRespondida(questao.id));
  const podeConfirmarEnvio = outrasRespondidas && atualTemResposta;

  // Grava a questão atual e conclui o roteiro
  const handleConfirmarEnvio = async () => {
    if (enviando || !podeConfirmarEnvio) return;
    if (!(await gravarQuestaoAtual())) return;
    try {
      setEnviando(true);
      await RoteiroAlunoService.enviarRoteiro(cpf, roteiro.id);
      onConcluido();
    } catch (err) {
      tratarErro(err);
      setEnviando(false);
    }
  };

  // Volta para "Meus Roteiros" gravando antes a questão atual (tempo e rascunho)
  const handleVoltar = async () => {
    if (enviando) return;
    await gravarQuestaoAtual();
    if (!prazoEncerradoRef.current) onVoltar();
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
        <button type="button" onClick={handleVoltar} disabled={enviando} data-testid="voltar-meus-roteiros">
          Voltar para Meus Roteiros
        </button>
      </div>

      {questoes.length > 0 && (
        <div className="mini-grafico" data-testid="mini-grafico">
          <div className="mini-grafico-itens">
            {questoes.map((q, indice) => {
              const estado = estadoDa(indice);
              return (
                <button
                  key={q.id}
                  type="button"
                  className={`mini-grafico-item mini-grafico-${estado}`}
                  onClick={() => irPara(indice)}
                  disabled={enviando}
                  title={`Questão ${indice + 1}: ${ESTADO_LABEL[estado]}`}
                  aria-label={`Questão ${indice + 1}: ${ESTADO_LABEL[estado]}`}
                  data-testid={`mini-grafico-questao-${indice + 1}`}
                  data-estado={estado}
                >
                  {indice + 1}
                </button>
              );
            })}
          </div>
          <div className="mini-grafico-legenda">
            {(Object.keys(ESTADO_LABEL) as EstadoQuestao[]).map(estado => (
              <span key={estado} className="mini-grafico-legenda-item">
                <span className={`mini-grafico-amostra mini-grafico-${estado}`} />
                {ESTADO_LABEL[estado]}
              </span>
            ))}
          </div>
        </div>
      )}

      {!questao ? (
        <div className="no-roteiros">Este roteiro não tem questões.</div>
      ) : (
        <div className="questao-atual" data-testid="questao-atual">
          <div className="questao-atual-topo">
            <span className="questao-numero" data-testid="questao-numero">
              Questão {indiceAtual + 1} de {questoes.length}
            </span>
            <span className="questao-tipo">{TIPO_LABEL[questao.tipo]}</span>
          </div>

          <h3 className="questao-titulo">{questao.titulo}</h3>
          <p className="questao-enunciado" data-testid="questao-enunciado">{questao.enunciado}</p>

          {questao.tipo === 'multipla' && questao.alternativas && (
            <div className="questao-alternativas" role="radiogroup" aria-label="Alternativas">
              {questao.alternativas.map(alternativa => (
                <label
                  key={alternativa.id}
                  className={`questao-alternativa ${valor === alternativa.id ? 'selecionada' : ''}`}
                  data-testid={`alternativa-${alternativa.id}`}
                >
                  <input
                    type="radio"
                    name={`alternativa-${questao.id}`}
                    value={alternativa.id}
                    checked={valor === alternativa.id}
                    onChange={() => { setValor(alternativa.id); setErro(''); }}
                  />
                  <strong>{alternativa.id})</strong> {alternativa.texto}
                </label>
              ))}
            </div>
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

          {questao.tipo === 'imagem' && (
            <div className="form-group questao-resposta questao-imagem">
              <label htmlFor="resposta-imagem">Sua resposta (imagem PNG, JPG, GIF ou WEBP, até 5 MB):</label>
              <input
                id="resposta-imagem"
                type="file"
                accept={TIPOS_DE_IMAGEM.join(',')}
                onChange={handleEscolherImagem}
                data-testid="resposta-imagem"
              />
              {previaImagem ? (
                <figure className="questao-imagem-previa">
                  <img src={previaImagem} alt="Imagem escolhida" />
                  <figcaption>{imagem?.name} (será gravada ao sair da questão ou confirmar o envio)</figcaption>
                </figure>
              ) : valor ? (
                <figure className="questao-imagem-previa">
                  <img
                    src={RoteiroAlunoService.urlDaImagem(valor)}
                    alt="Imagem enviada"
                    onError={e => { e.currentTarget.style.display = 'none'; }}
                  />
                  <figcaption>Imagem enviada</figcaption>
                </figure>
              ) : null}
            </div>
          )}

          {erro && (
            <div className="error-message" data-testid="responder-erro">
              {erro}
            </div>
          )}

          <div className="questao-navegacao">
            <button
              type="button"
              onClick={() => irPara(indiceAtual - 1)}
              disabled={enviando || indiceAtual === 0}
              data-testid="questao-anterior"
            >
              Anterior
            </button>

            <button
              type="button"
              className="confirmar-envio-btn"
              onClick={handleConfirmarEnvio}
              disabled={enviando || !podeConfirmarEnvio}
              title={podeConfirmarEnvio ? 'Enviar o roteiro' : 'Disponível na última questão pendente, depois de respondê-la'}
              data-testid="confirmar-envio"
            >
              Confirmar envio
            </button>

            <button
              type="button"
              onClick={() => irPara(indiceAtual + 1)}
              disabled={enviando || indiceAtual === questoes.length - 1}
              data-testid="questao-proxima"
            >
              Próxima
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ResponderRoteiro;
