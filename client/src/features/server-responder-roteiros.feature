@responder-servico
Feature: Responder roteiros (serviço)
  As a aluno regularmente matriculado numa disciplina
  I want to que o sistema armazene minhas respostas aos roteiros e o tempo utilizado em cada questão
  So that o professor e os monitores possam corrigir minhas respostas e analisar o tempo que levei em cada questão

  Background:
    Given o aluno "Maria Teste" com CPF "900.000.000-01" está matriculado na turma "Teste Responder - 2099.1"
    And o roteiro "Roteiro Teste - Árvores AVL" da turma "Teste Responder - 2099.1" está aberto e possui 3 questões de texto

  # Responder uma questão
  Scenario: sistema registra o tempo gasto ao responder uma questão
    Given o aluno "Maria Teste" abriu o roteiro "Roteiro Teste - Árvores AVL"
    When o aluno "Maria Teste" envia a resposta "É a diferença de altura entre as subárvores." para a questão 1 do roteiro "Roteiro Teste - Árvores AVL", após "42" segundos
    Then o sistema armazena a resposta "É a diferença de altura entre as subárvores." do aluno "Maria Teste" para a questão 1 do roteiro "Roteiro Teste - Árvores AVL"
    And o sistema registra "42" segundos como tempo do aluno "Maria Teste" na questão 1 do roteiro "Roteiro Teste - Árvores AVL"

  # Retomada após interrupção (roteiro inacabado)
  Scenario: sistema mantém os tempos registrados quando o aluno retoma um roteiro inacabado
    Given o aluno "Maria Teste" respondeu as questões 1 e 2 do roteiro "Roteiro Teste - Árvores AVL", levando "40" e "60" segundos, respectivamente
    When o aluno "Maria Teste" abre novamente o roteiro "Roteiro Teste - Árvores AVL"
    Then o sistema apresenta a questão 3 como a próxima questão a ser respondida pelo aluno "Maria Teste"
    And o sistema registra "40" segundos como tempo do aluno "Maria Teste" na questão 1 do roteiro "Roteiro Teste - Árvores AVL"
    And o sistema registra "60" segundos como tempo do aluno "Maria Teste" na questão 2 do roteiro "Roteiro Teste - Árvores AVL"

  # Concluir roteiro
  Scenario: sistema marca o roteiro como respondido após o envio com todas as questões respondidas
    Given o aluno "Maria Teste" respondeu as questões 1, 2 e 3 do roteiro "Roteiro Teste - Árvores AVL"
    When o aluno "Maria Teste" confirma o envio do roteiro "Roteiro Teste - Árvores AVL"
    Then o sistema marca o roteiro "Roteiro Teste - Árvores AVL" como "respondido" pelo aluno "Maria Teste"
    And o sistema registra a data e a hora de envio do roteiro "Roteiro Teste - Árvores AVL" para o aluno "Maria Teste"

  # Prazo expirado
  Scenario: sistema não aceita respostas após o encerramento do prazo do roteiro
    Given o aluno "Maria Teste" respondeu a questão 1 do roteiro "Roteiro Teste - Árvores AVL", levando "30" segundos
    And o prazo do roteiro "Roteiro Teste - Árvores AVL" se encerrou
    When o aluno "Maria Teste" envia a resposta "Resposta atrasada" para a questão 1 do roteiro "Roteiro Teste - Árvores AVL", após "10" segundos
    Then o sistema recusa a operação com a mensagem "O prazo para responder este roteiro já se encerrou."
    And o sistema não armazena a resposta "Resposta atrasada" do aluno "Maria Teste" para a questão 1 do roteiro "Roteiro Teste - Árvores AVL"
    And o sistema registra "30" segundos como tempo do aluno "Maria Teste" na questão 1 do roteiro "Roteiro Teste - Árvores AVL"

  # Envio automático
  Scenario: sistema envia automaticamente o roteiro incompleto ao fim do prazo
    Given o aluno "Maria Teste" respondeu a questão 1 do roteiro "Roteiro Teste - Árvores AVL", levando "30" segundos
    And o prazo do roteiro "Roteiro Teste - Árvores AVL" se encerrou
    When o aluno "Maria Teste" consulta a lista dos seus roteiros
    Then o sistema marca o roteiro "Roteiro Teste - Árvores AVL" como "enviado" pelo aluno "Maria Teste"
    And o sistema registra "30" segundos como tempo do aluno "Maria Teste" na questão 1 do roteiro "Roteiro Teste - Árvores AVL"
    And o sistema registra as questões 2 e 3 do roteiro "Roteiro Teste - Árvores AVL" como não respondidas pelo aluno "Maria Teste"
    And o sistema registra o prazo do roteiro "Roteiro Teste - Árvores AVL" como data e hora de envio do aluno "Maria Teste"

  # Alunos fora da turma
  Scenario: aluno não pode responder roteiro de uma turma em que não está matriculado
    Given o aluno "Pedro Teste" com CPF "900.000.000-02" não está matriculado na turma "Teste Responder - 2099.1"
    When o aluno "Pedro Teste" tenta abrir o roteiro "Roteiro Teste - Árvores AVL"
    Then o sistema recusa a operação com a mensagem "Você não está matriculado na turma deste roteiro."
    And o sistema não registra nenhuma resposta do aluno "Pedro Teste" no roteiro "Roteiro Teste - Árvores AVL"
