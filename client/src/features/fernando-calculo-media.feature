Feature: Cálculo automático de média   
    As a professor
    I want to inserir todas as notas do aluno
    So that eu possa ver a média do aluno

Scenario: calculo automático de média simples após registro da ultima nota sem arredondamento

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And na linha da aluna "Marina" vejo as notas "10.0", "8.0", "10.0", "8.0", "10.0", "-"  nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
When registro a nota "8.0" na meta "Refactoring"
Then na linha da aluna "Marina" vejo as notas "10.0", "8.0", "10.0", "8.0", "10.0", "8.0" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "9.0"


Scenario: calculo automático de média simples após registro da ultima nota com arredondamento de uma casa decimal para cima

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And na linha da aluna "Marina" vejo as notas "7.0", "-", "7.0", "7.0", "7.0", "7.0"  nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
When registro a nota "6.1" na meta "Configuration Management"
Then na linha da aluna "Marina" vejo as notas "7.0", "6.1", "7.0", "7.0", "7.0", "7.0" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "6.9"


Scenario: calculo automático de média ponderada após registro da ultima nota sem arredondamento

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric with weights"
And os pesos são "2.0", "2.0", "2.0", "2.0", "1.0" e "1.0" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente
And na linha da aluna "Marina" vejo as notas "10.0", "-", "10.0", "5.0", "10.0", "10.0"  nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
When registro a nota "2.5" na meta "Configuration Management"
Then na linha da aluna "Marina" vejo as notas "10.0", "2.5", "10.0", "5.0", "10.0", "10.0" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "7.5"


Scenario: calculo automático de média ponderada após registro da ultima nota com arredondamento de uma casa decimal para cima

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric with weights"
And os pesos são "2.0", "2.0", "2.0", "2.0", "1.0" e "1.0" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente
And na linha da aluna "Marina" vejo as notas "10.0", "-", "10.0", "5.0", "10.0", "10.0"  nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
When registro a nota "2.6" na meta "Configuration Management"
Then na linha da aluna "Marina" vejo as notas "10.0", "2.6", "10.0", "5.0", "10.0", "10.0" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "7.6"


Scenario: calculo automático de média por conceitos após registro da ultima nota sem arredondamento

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Concepts"
And na linha da aluna "Marina" vejo os conceitos "MA", "MA", "MA", "MA", "-", "MPA" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
When registro a nota "MPA" na meta "Tests"
Then na linha da aluna "Marina" vejo os conceitos "MA", "MA", "MA", "MA", "MPA", "MPA" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "9.0"


Scenario Outline: cálculo automático com médias exatamente nos valores de fronteira

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And na linha da aluna "Marina" vejo as notas "<nota>", "<nota>", "<nota>", "<nota>", "<nota>", "-" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
When registro a nota "<nota>" na meta "Refactoring"
Then na linha da aluna "Marina" vejo as notas "<nota>", "<nota>", "<nota>", "<nota>", "<nota>", "<nota>" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "<media>"

Examples:
    | nota | media |
    | 0    | 0.0   |
    | 3    | 3.0   |
    | 7    | 7.0   |
    | 10   | 10.0  |


Scenario: média deixa de ser exibida quando uma nota é removida

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And na linha da aluna "Marina" vejo as notas "7", "7", "7", "7", "7", "7" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "7.0"
When apago a nota na meta "Refactoring"
Then na linha da aluna "Marina" vejo as notas "7", "7", "7", "7", "7", "-" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
