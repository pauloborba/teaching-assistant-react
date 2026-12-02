# Cenários de GUI de features/Notificação.feature, executados pelo Cypress.
# Rode com o servidor em modo de teste (NODE_ENV=test), que não lê nem grava server/data.
@resultados-gui
Feature: Notificação de resultados finais

  Enviar por e-mail a cada aluno o seu resultado final na disciplina

  # Cenários de GUI

  # Requisitos: RF1, RNF5
  @gui
  Scenario: Liberação do envio dos resultados para toda a turma
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And a turma "2026.2 de ESS" possui apenas os alunos "Maria Silva" e "João Souza", ambos com e-mail cadastrado e status de envio "Não enviado"
    And "Maria Silva" possui o resultado "Aprovado" e "João Souza" possui o resultado "Final"
    When eu libero o envio dos resultados para toda a turma
    Then eu vejo a mensagem "E-mails enviados com sucesso"
    And "Maria Silva" recebe um e-mail informando apenas o próprio resultado "Aprovado"
    And "João Souza" recebe um e-mail informando apenas o próprio resultado "Final"
    And o status de envio de "Maria Silva" e de "João Souza" passa a ser "Enviado"


  # Requisitos: RNF5
  @gui @rejeicao
  Scenario: Bloqueio do envio apenas para alunos com notas pendentes
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And a turma "2026.2 de ESS" possui apenas os alunos "Maria Silva" e "João Souza", ambos com e-mail cadastrado e status de envio "Não enviado"
    And "Maria Silva" possui o resultado "Aprovado"
    And "João Souza" está sem conceito cadastrado na meta "Tests"
    When eu libero o envio dos resultados para toda a turma
    Then eu vejo a mensagem "E-mails enviados com sucesso para os alunos com resultado definido"
    And eu vejo o aviso de que "João Souza" não recebeu o resultado por ter nota pendente na meta "Tests"
    And "Maria Silva" recebe um e-mail informando apenas o próprio resultado "Aprovado"
    And nenhum e-mail de resultado final é enviado para "João Souza"
    And o status de envio de "Maria Silva" passa a ser "Enviado" e o de "João Souza" permanece "Não enviado"


  # Requisitos: RF1, RNF5
  @gui
  Scenario: Envio individual apenas para os alunos selecionados
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And a turma "2026.2 de ESS" possui apenas os alunos "Maria Silva", "João Souza" e "Pedro Silva", todos com e-mail cadastrado, resultado definido e status de envio "Não enviado"
    When eu seleciono os alunos "Maria Silva" e "Pedro Silva"
    And eu libero o envio dos resultados para os alunos selecionados
    Then eu vejo a mensagem "E-mails enviados com sucesso"
    And "Maria Silva" e "Pedro Silva" recebem um e-mail informando apenas o próprio resultado
    And nenhum e-mail de resultado final é enviado para "João Souza"
    And o status de envio de "Maria Silva" e de "Pedro Silva" passa a ser "Enviado" e o de "João Souza" permanece "Não enviado"


  # Requisitos: RF4
  @gui
  Scenario: Edição do conteúdo do e-mail antes da liberação do envio
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And o aluno "Pedro Silva" possui o resultado "Aprovado", e-mail cadastrado e status de envio "Não enviado"
    When eu abro a pré-visualização do e-mail de "Pedro Silva"
    And eu acrescento ao texto do e-mail a mensagem "Parabéns pela dedicação durante o semestre!"
    And eu libero o envio do e-mail
    Then eu vejo a mensagem "E-mail enviado com sucesso"
    And "Pedro Silva" recebe um e-mail com o resultado "Aprovado" e a mensagem "Parabéns pela dedicação durante o semestre!"
    And o status de envio de "Pedro Silva" passa a ser "Enviado"


  # Requisitos: RNF2, RNF6
  @gui
  Scenario: Mensagem de erro com detalhes recolhidos quando um envio falha
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And a turma "2026.2 de ESS" possui apenas os alunos "João Souza" e "Ana Lima", ambos com resultado definido e status de envio "Não enviado"
    And "João Souza" possui o e-mail "joao@cin.ufpe.br" e "Ana Lima" não possui e-mail cadastrado
    When eu libero o envio dos resultados para toda a turma
    Then eu vejo a mensagem de erro "Erro ao enviar as mensagens", com a seção "Detalhes" recolhida
    And a seção "Detalhes" informa que "Ana Lima" não recebeu o resultado porque não possui e-mail cadastrado
    And eu vejo a opção de tentar o envio novamente
    And o status de envio de "João Souza" passa a ser "Enviado" e o de "Ana Lima" passa a ser "Pendente"


  # Requisitos: RNF2, RNF3
  @gui
  Scenario: Nova tentativa de envio apenas para alunos com envio pendente
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And o aluno "Pedro Silva" possui o resultado "Aprovado" com status de envio "Enviado"
    And a aluna "Ana Lima" possui o resultado "Final" com status de envio "Pendente", após uma falha por não possuir e-mail cadastrado
    And o e-mail "ana.lima@cin.ufpe.br" foi cadastrado para "Ana Lima" depois da falha
    When eu solicito uma nova tentativa de envio para os alunos com envio pendente
    Then eu vejo a mensagem "E-mails enviados com sucesso"
    And o status de envio de "Ana Lima" passa a ser "Enviado"
    And nenhum novo e-mail de resultado final é enviado para "Pedro Silva"


  # Requisitos: RNF3
  @gui @rejeicao
  Scenario: Bloqueio de reenvio individual de resultado já enviado
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And o aluno "Pedro Silva" possui o resultado "Aprovado" com status de envio "Enviado"
    When eu tento liberar novamente o envio individual do resultado de "Pedro Silva"
    Then eu vejo a mensagem de alerta "O e-mail com o resultado final deste aluno já foi enviado"
    And eu permaneço na página "Resultados Finais" da turma "2026.2 de ESS"
    And nenhum novo e-mail de resultado final é enviado para "Pedro Silva"
    And o status de envio de "Pedro Silva" permanece "Enviado"


  # Requisitos: RF4
  @gui
  Scenario: E-mail de atualização enviado automaticamente após mudança de resultado
    Given eu estou na página "Avaliações" da turma "2026.2 de ESS"
    And a aluna "Maria Silva" possui "MPA" em todas as metas, com média "7,0" e resultado "Aprovado"
    And o resultado "Aprovado" de "Maria Silva" já foi enviado por e-mail
    When eu altero o conceito de "Maria Silva" na meta "Tests" para "MANA"
    Then eu vejo a mensagem "Resultado atualizado e e-mail de atualização enviado para Maria Silva"
    And o resultado de "Maria Silva" passa a ser "Final"
    And "Maria Silva" recebe um e-mail de atualização informando o resultado "Final" no lugar do resultado "Aprovado"


  # Requisitos: RF4, RNF3
  @gui
  Scenario: Alteração de conceito sem mudança de resultado não gera e-mail de atualização
    Given eu estou na página "Avaliações" da turma "2026.2 de ESS"
    And a aluna "Maria Silva" possui "MPA" em todas as metas, com média "7,0" e resultado "Aprovado"
    And o resultado "Aprovado" de "Maria Silva" já foi enviado por e-mail
    When eu altero o conceito de "Maria Silva" na meta "Tests" para "MA"
    Then a média de "Maria Silva" passa a ser "7,5" e o resultado continua "Aprovado"
    And nenhum e-mail de atualização é enviado para "Maria Silva"
    And o status de envio de "Maria Silva" permanece "Enviado"

  # Requisitos: RF3, RNF4
  @gui
  Scenario: Pré-visualização do e-mail com o resultado, a disciplina, o período e o corretor
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And o aluno "Pedro Silva" possui o resultado "Aprovado", e-mail cadastrado e status de envio "Não enviado"
    When eu abro a pré-visualização do e-mail de "Pedro Silva"
    Then a pré-visualização apresenta o assunto "Resultado final - ESS (2026.2)"
    And o texto do e-mail apresenta o resultado "Aprovado", a disciplina "ESS", o período "2026.2" e o corretor "Paulo Borba"
    And o texto do e-mail não apresenta o CPF de "Pedro Silva"
    And nenhum e-mail de resultado final é enviado para "Pedro Silva"
    And o status de envio de "Pedro Silva" permanece "Não enviado"


  # Requisitos: RF1, RF4
  @gui
  Scenario: Cancelamento da pré-visualização descarta a edição sem enviar o e-mail
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And o aluno "Pedro Silva" possui o resultado "Aprovado", e-mail cadastrado e status de envio "Não enviado"
    When eu abro a pré-visualização do e-mail de "Pedro Silva"
    And eu acrescento ao texto do e-mail a mensagem "Parabéns pela dedicação durante o semestre!"
    And eu cancelo a pré-visualização
    Then a pré-visualização do e-mail é fechada
    And nenhum e-mail de resultado final é enviado para "Pedro Silva"
    And o status de envio de "Pedro Silva" permanece "Não enviado"
    And a mensagem "Parabéns pela dedicação durante o semestre!" não aparece ao abrir novamente a pré-visualização do e-mail de "Pedro Silva"


  # Requisitos: RF4
  @gui @rejeicao
  Scenario Outline: E-mail sem texto não pode ser liberado
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And o aluno "Pedro Silva" possui o resultado "Aprovado", e-mail cadastrado e status de envio "Não enviado"
    When eu abro a pré-visualização do e-mail de "Pedro Silva"
    And eu deixo o texto do e-mail "<texto>"
    Then a opção de liberar o envio do e-mail fica indisponível
    And nenhum e-mail de resultado final é enviado para "Pedro Silva"
    And o status de envio de "Pedro Silva" permanece "Não enviado"

    Examples:
      | texto                   |
      | vazio                   |
      | só com espaços          |
      | só com quebras de linha |


  # Requisitos: RNF2
  @gui
  Scenario: Nova tentativa pela mensagem de erro depois de corrigir o cadastro do aluno
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And a turma "2026.2 de ESS" possui apenas os alunos "João Souza" e "Ana Lima", ambos com resultado definido e status de envio "Não enviado"
    And "João Souza" possui o e-mail "joao@cin.ufpe.br" e "Ana Lima" não possui e-mail cadastrado
    When eu libero o envio dos resultados para toda a turma
    And o e-mail "ana.lima@cin.ufpe.br" é cadastrado para "Ana Lima"
    And eu escolho "Tentar novamente" na mensagem de erro
    Then eu vejo a mensagem "E-mails enviados com sucesso"
    And "Ana Lima" recebe um e-mail informando apenas o próprio resultado "Aprovado"
    And "João Souza" recebe apenas um e-mail de resultado final
    And o status de envio de "João Souza" e de "Ana Lima" passa a ser "Enviado"


  # Requisitos: RNF5
  @gui @rejeicao
  Scenario: Liberação rejeitada quando todos os alunos têm notas pendentes
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And a turma "2026.2 de ESS" possui apenas os alunos "Maria Silva" e "João Souza", ambos com e-mail cadastrado e status de envio "Não enviado"
    And "Maria Silva" está sem conceito cadastrado na meta "Tests"
    And "João Souza" está sem conceito cadastrado nas metas "Design" e "Tests"
    When eu libero o envio dos resultados para toda a turma
    Then eu vejo a mensagem de alerta "Nenhum e-mail foi enviado: os alunos escolhidos têm notas pendentes"
    And eu vejo o aviso de que "Maria Silva" não recebeu o resultado por ter nota pendente na meta "Tests"
    And eu vejo o aviso de que "João Souza" não recebeu o resultado por ter nota pendente nas metas "Design" e "Tests"
    And nenhum e-mail de resultado final é enviado para "Maria Silva"
    And nenhum e-mail de resultado final é enviado para "João Souza"
    And o status de envio de "Maria Silva" e de "João Souza" permanece "Não enviado"
    And as opções de pré-visualizar e de enviar o e-mail de "João Souza" ficam indisponíveis


  # Requisitos: RNF3
  @gui @rejeicao
  Scenario: Liberação para a turma não reenvia resultados já enviados
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And a turma "2026.2 de ESS" possui apenas os alunos "Maria Silva" e "Pedro Silva", ambos com o resultado "Aprovado" já enviado por e-mail
    When eu libero o envio dos resultados para toda a turma
    Then eu vejo a mensagem de alerta "Os resultados já tinham sido enviados; nenhum e-mail foi enviado novamente"
    And nenhum novo e-mail de resultado final é enviado para "Maria Silva"
    And nenhum novo e-mail de resultado final é enviado para "Pedro Silva"
    And o status de envio de "Maria Silva" e de "Pedro Silva" permanece "Enviado"


  # Requisitos: RF4, RNF3
  @gui @rejeicao
  Scenario: Envio de e-mail editado rejeitado para resultado já enviado
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And o aluno "Pedro Silva" possui o resultado "Aprovado" com status de envio "Enviado"
    When eu abro a pré-visualização do e-mail de "Pedro Silva"
    And eu acrescento ao texto do e-mail a mensagem "Correção: desconsidere o e-mail anterior."
    And eu libero o envio do e-mail
    Then eu vejo a mensagem de alerta "O e-mail com o resultado final deste aluno já foi enviado"
    And nenhum novo e-mail de resultado final é enviado para "Pedro Silva"
    And o status de envio de "Pedro Silva" permanece "Enviado"


  # Requisitos: RF3 (regras da prova final)
  @gui
  Scenario Outline: Cadastro da nota da prova final define o resultado na final
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And o aluno "João Souza" possui o resultado "Final", com média "6,5", e-mail cadastrado e status de envio "Não enviado"
    When eu cadastro a nota "<nota>" na prova final de "João Souza"
    Then eu vejo a mensagem "Nota da prova final salva"
    And a média final de "João Souza" passa a ser "<media final>" e o resultado passa a ser "<resultado>"
    And nenhum e-mail de resultado final é enviado para "João Souza"
    And o status de envio de "João Souza" permanece "Não enviado"

    Examples:
      | nota | media final | resultado          |
      | 3,5  | 5,0         | Aprovado na final  |
      | 3,4  | 4,95        | Reprovado na final |
      | 10   | 8,25        | Aprovado na final  |


  # Requisitos: RNF2
  @gui @rejeicao
  Scenario Outline: Nota da prova final fora de 0 a 10 ou não numérica é rejeitada
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And o aluno "João Souza" possui o resultado "Final", com média "6,5", e-mail cadastrado e status de envio "Não enviado"
    When eu cadastro a nota "<nota>" na prova final de "João Souza"
    Then eu vejo a mensagem "<mensagem>"
    And o resultado de "João Souza" continua "Final", sem nota da prova final

    Examples:
      | nota       | mensagem                                                   |
      | 10,1       | A nota da prova final deve estar entre 0 e 10              |
      | -0,1       | A nota da prova final deve estar entre 0 e 10              |
      | sete       | Informe a nota da prova final com números, por exemplo 4,5 |
      | 4,5 pontos | Informe a nota da prova final com números, por exemplo 4,5 |


  # Requisitos: RF4
  @gui
  Scenario: E-mail de atualização quando a nota da prova final muda um resultado já enviado
    Given eu estou na página "Resultados Finais" da turma "2026.2 de ESS"
    And o aluno "João Souza" possui o resultado "Final", com média "6,5", e-mail cadastrado e status de envio "Enviado"
    When eu cadastro a nota "2,0" na prova final de "João Souza"
    Then eu vejo a mensagem "Resultado atualizado e e-mail de atualização enviado para João Souza"
    And a média final de "João Souza" passa a ser "4,25" e o resultado passa a ser "Reprovado na final"
    And "João Souza" recebe um e-mail de atualização informando o resultado "Reprovado na final" no lugar do resultado "Final"
    And nenhum novo e-mail de resultado final é enviado para "João Souza"
    And o status de envio de "João Souza" permanece "Enviado"


  # Requisitos: RF4, RNF2
  @gui
  Scenario: Falha no e-mail de atualização é informada na página de avaliações
    Given eu estou na página "Avaliações" da turma "2026.2 de ESS"
    And a aluna "Maria Silva" possui "MPA" em todas as metas, com média "7,0" e resultado "Aprovado"
    And o resultado "Aprovado" de "Maria Silva" já foi enviado por e-mail
    And o e-mail de "Maria Silva" foi removido do cadastro depois do envio
    When eu altero o conceito de "Maria Silva" na meta "Tests" para "MANA"
    Then eu vejo o aviso de que o resultado de "Maria Silva" mudou para "Final", mas o e-mail de atualização não foi enviado porque ela não possui e-mail cadastrado
    And nenhum e-mail de atualização é enviado para "Maria Silva"
    And o status de envio de "Maria Silva" passa a ser "Pendente"
