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

  # Estes cenários correspondem aos testes Jest em server/src/__tests__/classes.api.test.ts.
  @servico
  Scenario: A API compara o desempenho usando as médias disponíveis
    Given uma turma com médias 6 para Ana, 7 para Bruno e 8 para Clara
    And Diego tem uma matrícula nessa turma, mas ainda não tem média
    And uma oferta anterior da disciplina não tem médias disponíveis
    When consulto GET /api/classes
    Then a resposta tem status 200
    And o JSON apresenta o desempenho de cada aluno da turma atual
      | aluno | relativePerformance |
      | Ana   | BELOW_AVERAGE        |
      | Bruno | AT_AVERAGE           |
      | Clara | ABOVE_AVERAGE        |
      | Diego | null                 |
    And todas as matrículas da oferta anterior retornam relativePerformance null

  @servico
  Scenario: A API conta apenas matrículas anteriores na mesma disciplina
    Given Bruno tem uma matrícula anterior e Clara tem duas na mesma disciplina
    And Ana tem matrículas em outra disciplina e em uma oferta futura da mesma disciplina
    And Diego não tem matrículas anteriores
    When consulto GET /api/classes
    Then a resposta tem status 200
    And o JSON apresenta a contagem de cada aluno da turma atual
      | aluno | priorFailureCount |
      | Ana   | 0                 |
      | Bruno | 1                 |
      | Clara | 2                 |
      | Diego | 0                 |
