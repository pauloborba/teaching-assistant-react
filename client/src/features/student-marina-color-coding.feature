Feature: Indicadores de desempenho e reprovações na aba Evaluations
  Como professor, quero comparar a média de cada aluno com a média da turma
  e consultar sua contagem de reprovações anteriores.

  Scenario: Identificar aluno abaixo da média da turma
    Given a turma "Engenharia de Software (2026/2)" tem média "7,0"
    And a aluna "Marina" tem média "6,5" e a contagem de matrículas anteriores na disciplina é 0
    When seleciono essa turma no filtro da aba "Evaluations"
    Then a coluna "Performance vs. class" mostra "Below average" para a aluna
    And a coluna "Prior failures" mostra "0" para a aluna

  Scenario: Identificar aluno com reprovação anterior
    Given a turma "Engenharia de Software (2026/2)" tem média "7,0"
    And a aluna "Marina" tem média "8,5" e a contagem de matrículas anteriores na disciplina é 1
    When seleciono essa turma no filtro da aba "Evaluations"
    Then a coluna "Performance vs. class" mostra "Above average" para a aluna
    And a coluna "Prior failures" mostra "1" para a aluna

  Scenario: Identificar aluno com reprovação anterior e abaixo da média da turma
    Given a turma "Engenharia de Software (2026/2)" tem média "7,0"
    And a aluna "Marina" tem média "6,5" e a contagem de matrículas anteriores na disciplina é 1
    When seleciono essa turma no filtro da aba "Evaluations"
    Then a coluna "Performance vs. class" mostra "Below average" para a aluna
    And a coluna "Prior failures" mostra "1" para a aluna

  Scenario: Identificar aluno acima da média e sem reprovação anterior
    Given a turma "Engenharia de Software (2026/2)" tem média "7,0"
    And a aluna "Marina" tem média "8,5" e a contagem de matrículas anteriores na disciplina é 0
    When seleciono essa turma no filtro da aba "Evaluations"
    Then a coluna "Performance vs. class" mostra "Above average" para a aluna
    And a coluna "Prior failures" mostra "0" para a aluna

  Scenario: Identificar aluno na média
    Given a turma "Engenharia de Software (2026/2)" tem média "7,0"
    And a aluna "Marina" tem média "7,0" e a contagem de matrículas anteriores na disciplina é 0
    When seleciono essa turma no filtro da aba "Evaluations"
    Then a coluna "Performance vs. class" mostra "At average" para a aluna
    And a coluna "Prior failures" mostra "0" para a aluna

  Scenario: Média da turma ainda não existe
    Given a turma "Engenharia de Software (2026/2)" tem média "indisponível"
    And a aluna "Marina" tem média "indisponível" e a contagem de matrículas anteriores na disciplina é 0
    When seleciono essa turma no filtro da aba "Evaluations"
    Then a coluna "Performance vs. class" mostra "Unavailable" para a aluna
    And a coluna "Prior failures" mostra "0" para a aluna

  Scenario: Média da turma existe e a do aluno não existe
    Given a turma "Engenharia de Software (2026/2)" tem média "8,0"
    And a aluna "Marina" tem média "indisponível" e a contagem de matrículas anteriores na disciplina é 0
    When seleciono essa turma no filtro da aba "Evaluations"
    Then a coluna "Performance vs. class" mostra "Unavailable" para a aluna
    And a coluna "Prior failures" mostra "0" para a aluna
