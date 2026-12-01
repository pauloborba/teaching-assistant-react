@responder-gui
Feature: Responder roteiros
  As a aluno regularmente matriculado numa disciplina
  I want to responder aos roteiros da disciplina pela área do estudante
  So that o professor e os monitores possam corrigir minhas respostas e analisar o tempo que levei em cada questão

  Background:
    Given eu sou o aluno "Maria Silva" com CPF "111.222.333-44", matriculado na turma "Estruturas de Dados - 2026.2"
    And o roteiro "Roteiro 3 - Árvores AVL" da turma "Estruturas de Dados - 2026.2" está aberto e possui 3 questões de texto

  # Responder uma questão
  Scenario: aluno responde uma questão e avança para a próxima
    Given estou na página "Responder Roteiro" do roteiro "Roteiro 3 - Árvores AVL"
    And vejo a questão 1 como a questão atual
    When eu informo a resposta "É a diferença de altura entre as subárvores."
    And eu seleciono a opção "Próxima"
    Then vejo a questão 2 como a questão atual
    And o mini gráfico indica que a questão 1 foi respondida
    And ainda estou na página "Responder Roteiro" do roteiro "Roteiro 3 - Árvores AVL"

  # Navegação entre questões
  Scenario: aluno navega para uma questão específica usando o mini gráfico
    Given estou na página "Responder Roteiro" do roteiro "Roteiro 3 - Árvores AVL"
    And o mini gráfico indica que a questão 3 ainda não foi vista
    When eu seleciono a questão 3 no mini gráfico
    Then vejo a questão 3 como a questão atual
    And o mini gráfico indica que a questão 1 foi vista e não foi respondida

  Scenario: rascunho da resposta é mantido ao navegar entre questões
    Given estou na página "Responder Roteiro" do roteiro "Roteiro 3 - Árvores AVL"
    And eu informo a resposta "Rascunho da questão 1"
    When eu seleciono a opção "Próxima"
    And eu seleciono a opção "Anterior"
    Then vejo a questão 1 como a questão atual
    And vejo a resposta "Rascunho da questão 1" no campo de resposta

  # Concluir roteiro
  Scenario: confirmar envio só fica habilitado na última questão pendente
    Given já respondi as questões 1 e 2 do roteiro "Roteiro 3 - Árvores AVL"
    And estou na página "Responder Roteiro" do roteiro "Roteiro 3 - Árvores AVL"
    And vejo a questão 3 como a questão atual
    Then a opção "Confirmar envio" está desabilitada
    When eu informo a resposta "Reduz a altura da subárvore desbalanceada."
    Then a opção "Confirmar envio" está habilitada

  Scenario: aluno finaliza o roteiro após responder a última questão
    Given já respondi as questões 1 e 2 do roteiro "Roteiro 3 - Árvores AVL"
    And estou na página "Responder Roteiro" do roteiro "Roteiro 3 - Árvores AVL"
    When eu informo a resposta "Reduz a altura da subárvore desbalanceada."
    And eu seleciono a opção "Confirmar envio"
    Then eu vejo a mensagem de sucesso "Roteiro respondido com sucesso!"
    And estou na página "Meus Roteiros"
    And vejo o roteiro "Roteiro 3 - Árvores AVL" com o status "Respondido"

  # Retomada após interrupção (roteiro inacabado)
  Scenario: aluno retoma um roteiro inacabado a partir da lista de roteiros
    Given já respondi as questões 1 e 2 do roteiro "Roteiro 3 - Árvores AVL"
    And estou na página "Meus Roteiros"
    And vejo o roteiro "Roteiro 3 - Árvores AVL" com o status "Em andamento"
    When eu seleciono o roteiro "Roteiro 3 - Árvores AVL"
    Then estou na página "Responder Roteiro" do roteiro "Roteiro 3 - Árvores AVL"
    And vejo a questão 3 como a questão atual

  # Prazo expirado
  Scenario: aluno tenta acessar roteiro com prazo já encerrado
    Given o roteiro "Roteiro 2 - Pilhas" da turma "Estruturas de Dados - 2026.2" teve o prazo encerrado sem que eu o abrisse
    And estou na página "Meus Roteiros"
    And vejo o roteiro "Roteiro 2 - Pilhas" com o status "Prazo encerrado"
    When eu seleciono o roteiro "Roteiro 2 - Pilhas"
    Then eu vejo a mensagem de erro "O prazo para responder este roteiro já se encerrou."
    And não estou na página "Responder Roteiro"

  # Envio automático
  Scenario: aluno vê o roteiro enviado automaticamente após o fim do prazo
    Given o roteiro "Roteiro 2 - Pilhas" da turma "Estruturas de Dados - 2026.2" teve o prazo encerrado com o meu roteiro em andamento
    When eu acesso a página "Meus Roteiros"
    Then vejo o roteiro "Roteiro 2 - Pilhas" com o status "Enviado"

  # Alunos fora da turma
  Scenario: aluno não vê roteiros de turmas em que não está matriculado
    Given o roteiro "Roteiro 1 - Listas" pertence apenas à turma "Algoritmos - 2026.2", em que não estou matriculado
    When eu acesso a página "Meus Roteiros"
    Then vejo o roteiro "Roteiro 3 - Árvores AVL" na minha lista de roteiros
    And não vejo o roteiro "Roteiro 1 - Listas" na minha lista de roteiros
