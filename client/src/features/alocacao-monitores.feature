@alocacao
Feature: Alocação de alunos a monitores
  As a professor da disciplina
  I want to alocar alunos aos monitores responsáveis de forma manual ou automática
  So that os monitores possam acompanhar o desenvolvimento de seus alunos de forma equilibrada

  # Alocação manual, remoção e transferência

  Scenario: Alocar manualmente com sucesso um aluno a um monitor
    Given o aluno "Fernanda" possui o status "Não Alocado"
    And o monitor "Lucas" é o único monitor com o status "Disponível"
    When aloco o aluno "Fernanda" ao monitor "Lucas"
    Then o monitor "Lucas" é o único responsável pelo aluno "Fernanda"
    And o aluno "Fernanda" possui o status "Alocado"

  Scenario: Tentar alocar um aluno a um monitor indisponível
    Given o monitor "Maria" possui o status "Indisponível"
    And o aluno "João" possui o status "Não Alocado"
    When tento alocar o aluno "João" ao monitor "Maria"
    Then a alocação é recusada pelo motivo "O monitor não está disponível"
    And o aluno "João" permanece com o status "Não Alocado"
    And o monitor "Maria" não possui o aluno "João" alocado

  Scenario: Tentar alocar um aluno já alocado a outro monitor
    Given o aluno "Bruno" está alocado ao monitor "Lucas"
    And o monitor "Maria" é o único monitor com o status "Disponível"
    When tento alocar o aluno "Bruno" ao monitor "Maria"
    Then a alocação é recusada pelo motivo "O aluno já possui um monitor alocado nesta disciplina"
    And o monitor "Lucas" permanece como o único responsável pelo aluno "Bruno"
    And o monitor "Maria" não possui o aluno "Bruno" alocado

  Scenario: Remover a alocação de um aluno com sucesso
    Given o monitor "Lucas" possui o status "Disponível"
    And o aluno "Fernanda" está alocado ao monitor "Lucas"
    When removo a alocação do aluno "Fernanda"
    Then o aluno "Fernanda" possui o status "Não Alocado"
    And o monitor "Lucas" não possui o aluno "Fernanda" alocado
    And o monitor "Lucas" permanece com o status "Disponível"

  Scenario: Transferir um aluno já alocado para outro monitor
    Given o aluno "Bruno" está alocado ao monitor "Lucas"
    And o monitor "Maria" é o único monitor com o status "Disponível"
    When transfiro o aluno "Bruno" para o monitor "Maria"
    Then o monitor "Maria" é o único responsável pelo aluno "Bruno"
    And o monitor "Lucas" não possui o aluno "Bruno" alocado
    And o aluno "Bruno" possui o status "Alocado"

  # Consulta de monitores disponíveis

  Scenario: Listar com sucesso todos os monitores 
    Given o monitor "Lucas" possui o status "Disponível"
    And o monitor "Maria" possui o status "Disponível"
    And o monitor "Pedro" possui o status "Indisponível"
    When solicito a consulta de monitores disponíveis
    Then a lista de resposta contém os monitores "Lucas" e "Maria"
    And a lista de resposta não contém o monitor "Pedro"

  # Alocação automática por média de alunos por monitor

  Scenario: Alocação automática sem sobra de alunos
    Given os alunos "Ana" e "Bruno" possuem o status "Não Alocado"
    And os monitores "Lucas" e "Maria" possuem o status "Disponível"
    And os monitores "Lucas" e "Maria" não possuem alunos alocados
    When executo a alocação automática por ordem "Alfabética"
    Then o aluno "Ana" fica alocado ao monitor "Lucas"
    And o aluno "Bruno" fica alocado ao monitor "Maria"
    And nenhum aluno possui o status "Não Alocado"

  Scenario: Alocação automática preservando alocações existentes até atingir a média
    Given o monitor "Lucas" possui o aluno "Pedro" alocado
    And o monitor "Maria" possui os alunos "Fernanda" e "João" alocados
    And o aluno "Carlos" possui o status "Não Alocado"
    When executo a alocação automática por ordem "Alfabética"
    Then o aluno "Carlos" é alocado ao monitor "Lucas"
    And o aluno "Pedro" permanece alocado ao monitor "Lucas"
    And os alunos "Fernanda" e "João" permanecem alocados ao monitor "Maria"
    And os monitores "Lucas" e "Maria" possuem exatamente 2 alunos alocados
    And nenhum aluno possui o status "Não Alocado"

  Scenario: Alocação automática sem retirar alunos de monitor acima da média
    Given o monitor "Maria" possui os alunos "Fernanda" e "João" alocados
    And o monitor "Lucas" não possui alunos alocados
    And o aluno "Carlos" possui o status "Não Alocado"
    When executo a alocação automática por ordem "Alfabética"
    Then o aluno "Carlos" é alocado ao monitor "Lucas"
    And os alunos "Fernanda" e "João" permanecem alocados ao monitor "Maria"
    And nenhum aluno possui o status "Não Alocado"

  Scenario: Alocação automática aleatória com sobra de alunos
    Given os alunos "Ana", "Bruno" e "Carlos" possuem o status "Não Alocado"
    And os monitores "Lucas" e "Maria" possuem o status "Disponível"
    And os monitores "Lucas" e "Maria" não possuem alunos alocados
    When executo a alocação automática por ordem "Aleatória"
    Then um dos monitores possui 2 alunos alocados
    And o outro monitor possui 1 aluno alocado
    And nenhum aluno possui o status "Não Alocado"

  Scenario: Alocação automática alfabética com sobra de alunos
    Given os alunos "Ana", "Bruno" e "Carlos" possuem o status "Não Alocado"
    And os monitores "Lucas" e "Maria" possuem o status "Disponível"
    And os monitores "Lucas" e "Maria" não possuem alunos alocados
    When executo a alocação automática por ordem "Alfabética"
    Then um dos monitores possui 2 alunos alocados
    And o outro monitor possui 1 aluno alocado
    And nenhum aluno possui o status "Não Alocado"

  Scenario: Alocação automática com três monitores e sobra de alunos
    Given os alunos "Ana", "Bruno", "Carlos" e "Daniel" possuem o status "Não Alocado"
    And os monitores "Lucas", "Maria" e "Pedro" possuem o status "Disponível"
    And os monitores "Lucas", "Maria" e "Pedro" não possuem alunos alocados
    When executo a alocação automática por ordem "Aleatória"
    Then um monitor possui 2 alunos alocados
    And dois monitores possuem 1 aluno alocado
    And nenhum aluno possui o status "Não Alocado"