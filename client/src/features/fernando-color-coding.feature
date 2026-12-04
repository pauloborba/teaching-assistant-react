Feature: Vizualização com cores da situação dos alunos
    
    As a professor
    I want to inserir todas as notas do aluno
    So that eu possa ver se o aluno foi aprovado, reprovado ou vai para a final

Scenario: coloração dos alunos quando ainda tem alguma nota não preenchida

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And o limiar de aprovação é "7.0" e o limiar para a final é "3.0"
And na linha da aluna "Marina" vejo as notas "10.0", "8.0", "10.0", "8.0", "-", "-"  nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
And o campo "média" da aluna "Marina" não está colorido
When registro a nota "8.0" na meta "Refactoring"
Then na linha da aluna "Marina" vejo as notas "10.0", "8.0", "10.0", "8.0", "-", "8.0" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
And o campo "média" da aluna "Marina" não está colorido


Scenario: coloração automática dos alunos quando a última nota é inserida para aluno aprovado

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And o limiar de aprovação é "7.0" e o limiar para a final é "3.0"
And na linha da aluna "Marina" vejo as notas "10.0", "8.0", "10.0", "8.0", "10.0", "-"  nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
And o campo "média" da aluna "Marina" não está colorido
When registro a nota "8.0" na meta "Refactoring"
Then na linha da aluna "Marina" vejo as notas "10.0", "8.0", "10.0", "8.0", "10.0", "8.0" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "9.0"
And o campo "média" da aluna "Marina" está colorido de verde


Scenario: coloração automática dos alunos quando a última nota é inserida para aluno indo para final

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And o limiar de aprovação é "7.0" e o limiar para a final é "3.0"
And na linha da aluna "Marina" vejo as notas "5", "5", "6", "4", "4", "-"  nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
And o campo "média" da aluna "Marina" não está colorido
When registro a nota "6" na meta "Refactoring"
Then na linha da aluna "Marina" vejo as notas "5", "5", "6", "4", "4", "6" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "5.0"
And o campo "média" da aluna "Marina" está colorido de amarelo


Scenario: coloração automática dos alunos quando a última nota é inserida para aluno reprovado

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And o limiar de aprovação é "7.0" e o limiar para a final é "3.0"
And na linha da aluna "Marina" vejo as notas "5", "2", "1", "4", "4", "-"  nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
And o campo "média" da aluna "Marina" não está colorido
When registro a nota "0" na meta "Refactoring"
Then na linha da aluna "Marina" vejo as notas "5", "2", "1", "4", "4", "0" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "2.7"
And o campo "média" da aluna "Marina" está colorido de vermelho


Scenario: coloração dos alunos com limiares diferentes

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And o limiar de aprovação é "8.0" e o limiar para a final é "3.0"
And na linha da aluna "Marina" vejo as notas "7", "7", "7", "7", "7", "-"  nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
And o campo "média" da aluna "Marina" não está colorido
When registro a nota "8" na meta "Refactoring"
Then na linha da aluna "Marina" vejo as notas "7", "7", "7", "7", "7", "8" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "7.2"
And o campo "média" da aluna "Marina" está colorido de amarelo


Scenario: coloração dos alunos com média conceitual

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Concepts"
And o limiar de aprovação é "8.0" e o limiar para a final é "3.0"
And na linha da aluna "Marina" vejo os conceitos "MA", "MA", "MA", "MA", "-", "MPA" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
And o campo "média" da aluna "Marina" não está colorido
When registro o conceito "MPA" na meta "Tests"
Then na linha da aluna "Marina" vejo os conceitos "MA", "MA", "MA", "MA", "MPA", "MPA" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "9.0"
And o campo "média" da aluna "Marina" está colorido de verde


Scenario: coloração dos alunos quando a média é arredondada e muda de faixa

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And o limiar de aprovação é "7.0" e o limiar para a final é "3.0"
And na linha da aluna "Marina" vejo as notas "7", "7", "7", "7", "7", "-"  nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
And o campo "média" da aluna "Marina" não está colorido
When registro a nota "6.6" na meta "Refactoring"
Then na linha da aluna "Marina" vejo as notas "7", "7", "7", "7", "7", "6.6" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "7.0"
And o campo "média" da aluna "Marina" está colorido de verde


Scenario: legenda das colorações da situação do aluno

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
Then abaixo das linhas dos alunos tem a legenda das cores
And a cor verde tem a informação "Aprovado"
And a cor amarelo tem a informação "Final"
And a cor vermelho tem a informação "Reprovado"


Scenario Outline: coloração da média nos limiares e imediatamente abaixo

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And o limiar de aprovação é "7.0" e o limiar para a final é "3.0"
And na linha da aluna "Marina" vejo as notas "<nota>", "<nota>", "<nota>", "<nota>", "<nota>", "-" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
And o campo "média" da aluna "Marina" não está colorido
When registro a nota "<nota>" na meta "Refactoring"
Then na linha da aluna "Marina" vejo as notas "<nota>", "<nota>", "<nota>", "<nota>", "<nota>", "<nota>" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "<media>"
And o campo "média" da aluna "Marina" está colorido de <cor>

Examples:
    | nota | media | cor      |
    | 7    | 7.0   | verde    |
    | 6.9  | 6.9   | amarelo  |
    | 3    | 3.0   | amarelo  |
    | 2.9  | 2.9   | vermelho |


Scenario: coloração é retirada quando uma nota é removida

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And o limiar de aprovação é "7.0" e o limiar para a final é "3.0"
And na linha da aluna "Marina" vejo as notas "7", "7", "7", "7", "7", "7" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "7.0"
And o campo "média" da aluna "Marina" está colorido de verde
When apago a nota na meta "Refactoring"
Then na linha da aluna "Marina" vejo as notas "7", "7", "7", "7", "7", "-" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "-"
And o campo "média" da aluna "Marina" não está colorido


Scenario: coloração é atualizada quando os limiares mudam

Given estou na página "Evaluations" na turma "ESS - (2026/1)"
And a turma está configurada com o tipo de média "Numeric without weights"
And o limiar de aprovação é "7.0" e o limiar para a final é "3.0"
And na linha da aluna "Marina" vejo as notas "4", "4", "4", "4", "4", "4" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "4.0"
And o campo "média" da aluna "Marina" está colorido de amarelo
When altero o limiar para a final para "5.0"
Then na linha da aluna "Marina" vejo as notas "4", "4", "4", "4", "4", "4" nas metas "Requirements", "Configuration Management", "Project Management", "Design", "Tests" e "Refactoring" respectivamente e média "4.0"
And o campo "média" da aluna "Marina" está colorido de vermelho
