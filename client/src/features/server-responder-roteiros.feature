@responder-servico
Feature: Responder roteiros (serviço)
  As a aluno regularmente matriculado numa disciplina
  I want to que o sistema armazene minhas respostas aos roteiros e o tempo utilizado em cada questão
  So that o professor e os monitores possam corrigir minhas respostas e analisar o tempo que levei em cada questão

  Background:
    Given o aluno "Maria Silva" com CPF "111.222.333-44" está matriculado na turma "Estruturas de Dados - 2026.2"
    And o roteiro "Roteiro 3 - Árvores AVL" da turma "Estruturas de Dados - 2026.2" está aberto e possui 3 questões de texto

  # Responder uma questão
  Scenario: sistema registra o tempo gasto ao responder uma questão
    Given o aluno "Maria Silva" abriu o roteiro "Roteiro 3 - Árvores AVL"
    When o aluno "Maria Silva" envia a resposta "É a diferença de altura entre as subárvores." para a questão 1, após "42" segundos
    Then o sistema armazena a resposta "É a diferença de altura entre as subárvores." do aluno "Maria Silva" para a questão 1 do roteiro "Roteiro 3 - Árvores AVL"
    And o sistema registra "42" segundos como tempo do aluno "Maria Silva" na questão 1 do roteiro "Roteiro 3 - Árvores AVL"

  # Navegação entre questões
  Scenario: sistema registra o tempo mesmo quando o aluno avança sem responder a questão
    Given o aluno "Maria Silva" abriu o roteiro "Roteiro 3 - Árvores AVL"
    When o aluno "Maria Silva" sai da questão 1 sem responder, após "15" segundos
    Then o sistema registra a questão 1 do roteiro "Roteiro 3 - Árvores AVL" como não respondida pelo aluno "Maria Silva"
    And o sistema registra "15" segundos como tempo do aluno "Maria Silva" na questão 1 do roteiro "Roteiro 3 - Árvores AVL"

  # Retomada após interrupção (roteiro inacabado)
  Scenario: sistema mantém e acumula os tempos quando o aluno retoma um roteiro inacabado
    Given o aluno "Maria Silva" respondeu as questões 1 e 2 do roteiro "Roteiro 3 - Árvores AVL", levando "40" e "60" segundos, respectivamente
    When o aluno "Maria Silva" abre novamente o roteiro "Roteiro 3 - Árvores AVL"
    Then o sistema apresenta a questão 3 como a próxima questão a ser respondida pelo aluno "Maria Silva"
    And o sistema registra "40" segundos como tempo do aluno "Maria Silva" na questão 1 do roteiro "Roteiro 3 - Árvores AVL"
    When o aluno "Maria Silva" volta à questão 1 e sai dela, após "20" segundos
    Then o sistema registra "60" segundos como tempo do aluno "Maria Silva" na questão 1 do roteiro "Roteiro 3 - Árvores AVL"
    And o sistema mantém a resposta já armazenada do aluno "Maria Silva" para a questão 1

  # Concluir roteiro
  Scenario: sistema marca o roteiro como respondido após o envio com todas as questões respondidas
    Given o aluno "Maria Silva" respondeu as questões 1, 2 e 3 do roteiro "Roteiro 3 - Árvores AVL"
    When o aluno "Maria Silva" confirma o envio do roteiro "Roteiro 3 - Árvores AVL"
    Then o sistema marca o roteiro "Roteiro 3 - Árvores AVL" como "respondido" pelo aluno "Maria Silva"
    And o sistema registra a data e a hora de envio do roteiro "Roteiro 3 - Árvores AVL" para o aluno "Maria Silva"

  Scenario: sistema não aceita o envio de roteiro com questões pendentes
    Given o aluno "Maria Silva" respondeu as questões 1 e 2 do roteiro "Roteiro 3 - Árvores AVL"
    When o aluno "Maria Silva" confirma o envio do roteiro "Roteiro 3 - Árvores AVL"
    Then o sistema recusa a operação com a mensagem "Responda todas as questões antes de enviar o roteiro."
    And o sistema mantém o roteiro "Roteiro 3 - Árvores AVL" como "em_andamento" para o aluno "Maria Silva"

  # Prazo expirado
  Scenario: sistema não aceita respostas após o encerramento do prazo do roteiro
    Given o aluno "Maria Silva" respondeu a questão 1 do roteiro "Roteiro 3 - Árvores AVL", levando "30" segundos
    And o prazo do roteiro "Roteiro 3 - Árvores AVL" se encerrou
    When o aluno "Maria Silva" envia a resposta "Resposta atrasada" para a questão 1, após "10" segundos
    Then o sistema recusa a operação com a mensagem "O prazo para responder este roteiro já se encerrou."
    And o sistema registra "30" segundos como tempo do aluno "Maria Silva" na questão 1 do roteiro "Roteiro 3 - Árvores AVL"
    And o sistema mantém a resposta já armazenada do aluno "Maria Silva" para a questão 1

  # Envio automático
  Scenario: sistema envia automaticamente o roteiro incompleto ao fim do prazo
    Given o aluno "Maria Silva" respondeu a questão 1 do roteiro "Roteiro 3 - Árvores AVL", levando "30" segundos
    And o prazo do roteiro "Roteiro 3 - Árvores AVL" se encerrou
    When o aluno "Maria Silva" consulta a lista dos seus roteiros
    Then o sistema marca o roteiro "Roteiro 3 - Árvores AVL" como "enviado" pelo aluno "Maria Silva"
    And o sistema registra "30" segundos como tempo do aluno "Maria Silva" na questão 1 do roteiro "Roteiro 3 - Árvores AVL"
    And o sistema registra as questões 2 e 3 do roteiro "Roteiro 3 - Árvores AVL" como não respondidas pelo aluno "Maria Silva"
    And o sistema registra o prazo do roteiro "Roteiro 3 - Árvores AVL" como data e hora de envio do aluno "Maria Silva"

  # Alunos fora da turma
  Scenario: aluno não pode responder roteiro de uma turma em que não está matriculado
    Given o aluno "Pedro Nunes" com CPF "555.666.777-88" não está matriculado na turma "Estruturas de Dados - 2026.2"
    When o aluno "Pedro Nunes" tenta abrir o roteiro "Roteiro 3 - Árvores AVL"
    Then o sistema recusa a operação com a mensagem "Você não está matriculado na turma deste roteiro."
    And o sistema não registra nenhuma resposta do aluno "Pedro Nunes" no roteiro "Roteiro 3 - Árvores AVL"

  # Formatos de resposta
  Scenario: sistema armazena resposta de múltipla escolha
    Given o roteiro "Roteiro 4 - Heaps" da turma "Estruturas de Dados - 2026.2" está aberto e possui 1 questão de múltipla escolha com as alternativas "A", "B", "C" e "D"
    And o aluno "Maria Silva" abriu o roteiro "Roteiro 4 - Heaps"
    When o aluno "Maria Silva" seleciona a alternativa "B" na questão 1, após "12" segundos
    Then o sistema armazena a alternativa "B" como resposta do aluno "Maria Silva" para a questão 1 do roteiro "Roteiro 4 - Heaps"

  Scenario: sistema não aceita alternativa que não pertence à questão
    Given o roteiro "Roteiro 4 - Heaps" da turma "Estruturas de Dados - 2026.2" está aberto e possui 1 questão de múltipla escolha com as alternativas "A", "B", "C" e "D"
    And o aluno "Maria Silva" abriu o roteiro "Roteiro 4 - Heaps"
    When o aluno "Maria Silva" seleciona a alternativa "E" na questão 1, após "12" segundos
    Then o sistema recusa a operação com a mensagem "Escolha uma das alternativas da questão."

  Scenario: sistema armazena imagem anexada como resposta
    Given o roteiro "Roteiro 5 - Grafos" da turma "Estruturas de Dados - 2026.2" está aberto e possui 1 questão com resposta em imagem
    And o aluno "Maria Silva" abriu o roteiro "Roteiro 5 - Grafos"
    When o aluno "Maria Silva" anexa a imagem "arvore-avl.png" à questão 1, após "25" segundos
    Then o sistema armazena uma imagem PNG como resposta do aluno "Maria Silva" para a questão 1 do roteiro "Roteiro 5 - Grafos"

  Scenario: sistema não aceita arquivo que não é imagem como resposta
    Given o roteiro "Roteiro 5 - Grafos" da turma "Estruturas de Dados - 2026.2" está aberto e possui 1 questão com resposta em imagem
    And o aluno "Maria Silva" abriu o roteiro "Roteiro 5 - Grafos"
    When o aluno "Maria Silva" anexa o arquivo "resposta.txt" à questão 1, após "25" segundos
    Then o sistema recusa a operação com a mensagem "Envie uma imagem PNG, JPG, GIF ou WEBP."
