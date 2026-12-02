import { Given, When, Then, After } from "@badeball/cypress-cucumber-preprocessor";

const SERVER = "http://localhost:3005";

// Pelo contrato de roteiros, os resultados vêm das respostas corrigidas dos alunos.
// Para "a turma X tem, no Roteiro R, média de acertos A, média de erros E e tempo T", o teste:
//   1. cadastra as questões e o roteiro R da turma X pelas rotas do cadastro de roteiros;
//   2. grava as respostas de um aluno com A notas 10 e E notas 0, enviadas T dias depois da abertura
//      (rota de apoio aos testes do relatório, porque "Corrigir roteiros" ainda não existe).
const ABERTURA = "2026-11-01T00:00:00.000Z";
const PRAZO = "2026-12-31T23:59:00.000Z";

// Aluno usado para responder os roteiros
const ALUNO = { name: "Aluno Teste Cypress", cpf: "999.888.777-55", email: "aluno.cypress@teste.com" };

// O que o cenário criou, para apagar no final
let turmasCriadas: string[] = [];
let roteirosCriados: string[] = [];
let questoesCriadas: string[] = [];

// "ESS - 2026.2" -> { topic: "ESS", year: 2026, semester: 2 }
const dadosDaTurma = (nome: string) => {
  const [, topic, year, semester] = nome.match(/^(.*) - (\d{4})\.(\d)$/)!;
  return { topic, year: Number(year), semester: Number(semester) };
};

const idDaTurma = (nome: string) => {
  const { topic, year, semester } = dadosDaTurma(nome);
  return `${topic}-${year}-${semester}`;
};

// "1 dia" -> 1, "7,5" -> 7.5
const numero = (valor: string) => parseFloat(valor.replace(",", "."));

// Cria a turma do zero (apaga antes, caso tenha sobrado de outra execução) e matricula o aluno
const criarTurma = (nome: string) => {
  cy.request({ method: "DELETE", url: `${SERVER}/api/classes/${idDaTurma(nome)}`, failOnStatusCode: false });
  cy.request("POST", `${SERVER}/api/classes`, dadosDaTurma(nome));
  cy.request({ method: "POST", url: `${SERVER}/api/students`, body: ALUNO, failOnStatusCode: false });
  cy.request("POST", `${SERVER}/api/classes/${idDaTurma(nome)}/enroll`, { studentCPF: ALUNO.cpf });
  turmasCriadas.push(nome);
};

// Cadastra as questões e o roteiro da turma; devolve (via alias) o id do roteiro
const criarRoteiro = (turma: string, titulo: string, totalQuestoes: number) => {
  const questaoIds: string[] = [];
  for (let i = 1; i <= totalQuestoes; i++) {
    cy.request("POST", `${SERVER}/api/questoes`, {
      titulo: `${titulo} (${idDaTurma(turma)}) - questão ${i}`, enunciado: `Questão ${i}`, tipo: "texto",
    }).then((resposta) => {
      questaoIds.push(resposta.body.id);
      questoesCriadas.push(resposta.body.id);
    });
  }
  return cy.then(() =>
    cy.request("POST", `${SERVER}/api/roteiros`, {
      titulo, dataAbertura: ABERTURA, prazoEntrega: PRAZO, questaoIds, turmaIds: [idDaTurma(turma)],
    })
  ).then((resposta) => {
    roteirosCriados.push(resposta.body.id);
    return resposta.body.id as string;
  });
};

// Preenche o formulário, clica em "Gerar relatório" e espera a resposta do servidor
const pedirRelatorio = (roteiro: string, turmaAtual: string, passadas: string[]) => {
  cy.intercept("GET", "**/api/relatorio-roteiro*").as("relatorio");
  cy.get("#turma-atual").should("contain", turmaAtual).select(idDaTurma(turmaAtual));
  cy.get("#roteiro").should("contain", roteiro).select(roteiro); // lista com os roteiros da turma atual
  passadas.forEach((passada) => {
    cy.get(`[data-testid="passada-${idDaTurma(passada)}"]`).check();
  });
  cy.get('[data-testid="gerar-relatorio"]').click();
  cy.wait("@relatorio");
};

After(() => {
  roteirosCriados.forEach((id) => {
    cy.request({ method: "DELETE", url: `${SERVER}/api/relatorio-roteiro/teste/respostas-corrigidas/${id}`, failOnStatusCode: false });
    cy.request({ method: "DELETE", url: `${SERVER}/api/roteiros/${id}`, failOnStatusCode: false });
  });
  questoesCriadas.forEach((id) => {
    cy.request({ method: "DELETE", url: `${SERVER}/api/questoes/${id}`, failOnStatusCode: false });
  });
  turmasCriadas.forEach((nome) => {
    cy.request({ method: "DELETE", url: `${SERVER}/api/classes/${idDaTurma(nome)}`, failOnStatusCode: false });
  });
  cy.request({ method: "DELETE", url: `${SERVER}/api/students/${ALUNO.cpf}`, failOnStatusCode: false });
  turmasCriadas = [];
  roteirosCriados = [];
  questoesCriadas = [];
});

// ---------- Given ----------

Given(
  "a turma {string} tem, no {string}, média de acertos {string}, média de erros {string} e tempo de entrega médio de {string}",
  (turma: string, roteiro: string, acertos: string, erros: string, tempo: string) => {
    const totalAcertos = numero(acertos);
    const totalErros = numero(erros);
    criarTurma(turma);
    criarRoteiro(turma, roteiro, totalAcertos + totalErros).then((roteiroId) => {
      cy.request("POST", `${SERVER}/api/relatorio-roteiro/teste/respostas-corrigidas`, {
        roteiroId,
        studentCPF: ALUNO.cpf,
        turmaId: idDaTurma(turma),
        notas: [...Array(totalAcertos).fill(10), ...Array(totalErros).fill(0)],
        diasAteEnvio: numero(tempo),
      });
    });
  }
);

Given("a turma {string} não tem resultados no {string}", (turma: string, roteiro: string) => {
  criarTurma(turma);
  criarRoteiro(turma, roteiro, 1); // o roteiro existe na turma, mas sem respostas corrigidas
});

Given("nenhuma turma passada tem resultados no {string}", (_roteiro: string) => {
  // Nada a cadastrar: só existem as turmas criadas no próprio cenário
});

Given("eu estou na página {string}", (pagina: string) => {
  // O relatório fica na aba "Roteiros", sub-aba "Relatório de desempenho"
  cy.visit("/");
  cy.get('[data-testid="roteiros-tab"]').click();
  cy.get('[data-testid="roteiros-subaba-desempenho"]').click();
  cy.get('[data-testid="titulo-pagina"]').should("have.text", pagina);
});

// ---------- When ----------

When(
  "eu peço o relatório do {string} da turma {string} em comparação com as turmas {string} e {string}",
  (roteiro: string, atual: string, passada1: string, passada2: string) => {
    pedirRelatorio(roteiro, atual, [passada1, passada2]);
  }
);

When("eu peço o relatório do {string} da turma {string}", (roteiro: string, atual: string) => {
  pedirRelatorio(roteiro, atual, []);
});

// ---------- Then ----------

Then("continuo na página {string}", (pagina: string) => {
  cy.get('[data-testid="titulo-pagina"]').should("have.text", pagina);
});

Then(
  "vejo na tabela, na linha {string}, média de acertos {string}, média de erros {string} e tempo de entrega médio de {string}",
  (linha: string, acertos: string, erros: string, tempo: string) => {
    cy.contains('[data-testid="linha-relatorio"]', linha).within(() => {
      cy.get('[data-testid="linha-acertos"]').should("have.text", acertos);
      cy.get('[data-testid="linha-erros"]').should("have.text", erros);
      cy.get('[data-testid="linha-tempo"]').should("have.text", tempo);
    });
  }
);

Then("não vejo na tabela linhas das turmas {string} e {string}", (turma1: string, turma2: string) => {
  cy.get('[data-testid="tabela-relatorio"]').should("not.contain", turma1).and("not.contain", turma2);
});

Then("não vejo na tabela a linha {string}", (linha: string) => {
  cy.get('[data-testid="tabela-relatorio"]').should("not.contain", linha);
});

Then("não vejo na tabela nenhuma linha", () => {
  cy.get('[data-testid="linha-relatorio"]').should("not.exist");
});

Then("eu vejo uma mensagem de erro {string}", (mensagem: string) => {
  cy.get('[data-testid="mensagem-erro"]').should("be.visible").and("have.text", mensagem);
});
