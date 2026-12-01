@responder-gui
Feature: Responder roteiros
  As a aluno regularmente matriculado numa disciplina
  I want to responder aos roteiros da disciplina pela área do estudante
  So that o professor e os monitores possam corrigir minhas respostas e analisar o tempo que levei em cada questão

  Background:
    Given eu sou o aluno "Maria Teste" com CPF "900.000.000-01", matriculado na turma "Teste Responder - 2099.1"
    And o roteiro "Roteiro Teste - Árvores AVL" da turma "Teste Responder - 2099.1" está aberto e possui 3 questões de texto

  # Responder uma questão
  Scenario: aluno responde uma questão e avança para a próxima
    Given estou na página "Responder Roteiro" do roteiro "Roteiro Teste - Árvores AVL"
    And vejo a questão 1 como a questão atual
    When eu informo a resposta "É a diferença de altura entre as subárvores."
    And eu seleciono a opção "Próxima"
    Then vejo a questão 2 como a questão atual
    And o mini gráfico indica que a questão 1 foi respondida
    And ainda estou na página "Responder Roteiro" do roteiro "Roteiro Teste - Árvores AVL"

  # Navegação entre questões
  Scenario: aluno navega para uma questão específica usando o mini gráfico
    Given estou na página "Responder Roteiro" do roteiro "Roteiro Teste - Árvores AVL"
    And o mini gráfico indica que a questão 3 ainda não foi vista
    When eu seleciono a questão 3 no mini gráfico
    Then vejo a questão 3 como a questão atual
    And o mini gráfico indica que a questão 1 foi vista e não foi respondida

  # Concluir roteiro 
  @responder-gui-visivel
  Scenario: aluno finaliza o roteiro após responder a última questão
    Given já respondi as questões 1 e 2 do roteiro "Roteiro Teste - Árvores AVL"
    And estou na página "Responder Roteiro" do roteiro "Roteiro Teste - Árvores AVL"
    And vejo a questão 3 como a questão atual
    When eu informo a resposta "Reduz a altura da subárvore desbalanceada."
    And eu seleciono a opção "Confirmar envio"
    Then eu vejo a mensagem de sucesso "Roteiro respondido com sucesso!"
    And estou na página "Meus Roteiros"
    And vejo o roteiro "Roteiro Teste - Árvores AVL" com o status "Respondido"

  # Retomada após interrupção (roteiro inacabado)
  Scenario: aluno retoma um roteiro inacabado a partir da lista de roteiros
    Given já respondi as questões 1 e 2 do roteiro "Roteiro Teste - Árvores AVL"
    And estou na página "Meus Roteiros"
    And vejo o roteiro "Roteiro Teste - Árvores AVL" com o status "Em andamento"
    When eu seleciono o roteiro "Roteiro Teste - Árvores AVL"
    Then sou levado à página "Responder Roteiro" do roteiro "Roteiro Teste - Árvores AVL"
    And vejo a questão 3 como a questão atual

  # Prazo expirado
  Scenario: aluno tenta acessar roteiro com prazo já encerrado
    Given o prazo do roteiro "Roteiro Teste - Árvores AVL" se encerrou
    And estou na página "Meus Roteiros"
    And vejo o roteiro "Roteiro Teste - Árvores AVL" com o status "Prazo encerrado"
    When eu seleciono o roteiro "Roteiro Teste - Árvores AVL"
    Then eu vejo a mensagem de erro "O prazo para responder este roteiro já se encerrou."
    And não estou na página "Responder Roteiro"
