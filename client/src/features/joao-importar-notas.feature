Feature: Importação de notas por planilha
    As a professor
    I want to importar as notas dos alunos por meio de uma planilha .csv
    So that eu perca menos tempo preenchendo notas

Background:
Given estou na tela de importar notas
And a turma "ESS - (2026/1)" está configurada com o modelo de avaliação "Conceitos (MA, MPA, MANA)"
And a turma "ESS - (2026/1)" possui o aluno "Roberto" com CPF "123.456.789-00" e o aluno "Carlos" com CPF "111.444.777-35"

Scenario: Importação bem-sucedida de uma planilha de notas
Given seleciono a planilha "notas.csv" com as linhas:
    | cpf            | Requirements | Design |
    | 123.456.789-00 | MA           | MPA    |
    | 111.444.777-35 | MANA         | MA     |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema mostra uma mensagem de confirmação de preenchimento
And na linha do aluno "Roberto" vejo a nota "MA" na meta "Requirements"
And na linha do aluno "Roberto" vejo a nota "MPA" na meta "Design"
And na linha do aluno "Carlos" vejo a nota "MANA" na meta "Requirements"
And na linha do aluno "Carlos" vejo a nota "MA" na meta "Design"

Scenario: Importação aceita conceitos escritos em minúsculas
Given seleciono a planilha "notas.csv" com as linhas:
    | cpf            | Requirements | Design |
    | 123.456.789-00 | ma           | Mpa    |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema mostra uma mensagem de confirmação de preenchimento
And na linha do aluno "Roberto" vejo a nota "MA" na meta "Requirements"
And na linha do aluno "Roberto" vejo a nota "MPA" na meta "Design"

Scenario: Importação aceita CPF sem pontuação
Given seleciono a planilha "notas.csv" com as linhas:
    | cpf         | Design |
    | 12345678900 | MA     |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema mostra uma mensagem de confirmação de preenchimento
And na linha do aluno "Roberto" vejo a nota "MA" na meta "Design"

Scenario Outline: Importação de planilha separada por vírgula ou por ponto e vírgula
Given seleciono a planilha "notas.csv" separada por "<separador>" com as linhas:
    | cpf            | Tests |
    | 123.456.789-00 | MPA   |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema mostra uma mensagem de confirmação de preenchimento
And na linha do aluno "Roberto" vejo a nota "MPA" na meta "Tests"

Examples:
    | separador |
    | ,         |
    | ;         |

Scenario: Importação sobrescreve notas já existentes
Given o aluno "Roberto" possui a nota "MANA" na meta "Requirements" da turma "ESS - (2026/1)"
And seleciono a planilha "notas.csv" com as linhas:
    | cpf            | Requirements |
    | 123.456.789-00 | MA           |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema mostra uma mensagem de confirmação de preenchimento
And na linha do aluno "Roberto" vejo a nota "MA" na meta "Requirements"

Scenario: Importação mantém as notas de metas ausentes da planilha e de células vazias
Given o aluno "Roberto" possui a nota "MPA" na meta "Design" da turma "ESS - (2026/1)"
And o aluno "Roberto" possui a nota "MANA" na meta "Tests" da turma "ESS - (2026/1)"
And seleciono a planilha "notas.csv" com as linhas:
    | cpf            | Requirements | Tests |
    | 123.456.789-00 | MA           |       |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema mostra uma mensagem de confirmação de preenchimento
And na linha do aluno "Roberto" vejo a nota "MA" na meta "Requirements"
And na linha do aluno "Roberto" vejo a nota "MPA" na meta "Design"
And na linha do aluno "Roberto" vejo a nota "MANA" na meta "Tests"

Scenario: Tentativa de importação com CPF não matriculado na turma
Given seleciono a planilha "notas.csv" com as linhas:
    | cpf            | Requirements |
    | 123.456.789-00 | MA           |
    | 390.533.447-05 | MPA          |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema recusa a importação
And exibe uma mensagem de erro informando que o CPF "390.533.447-05" não foi encontrado na turma
And nenhuma nota da turma "ESS - (2026/1)" foi alterada

Scenario: Tentativa de upload de arquivo com formato inválido
Given seleciono o arquivo "notas.xlsx", que não é do tipo .csv
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema recusa a importação
And exibe uma mensagem de erro de leitura da planilha
And nenhuma nota da turma "ESS - (2026/1)" foi alterada

Scenario: Tentativa de importação de planilha sem a coluna cpf
Given seleciono a planilha "notas.csv" com as linhas:
    | Requirements |
    | MA           |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema recusa a importação
And exibe uma mensagem de erro informando que a coluna "cpf" é obrigatória
And nenhuma nota da turma "ESS - (2026/1)" foi alterada

Scenario Outline: Tentativa de importação com conceito inválido
Given seleciono a planilha "notas.csv" com as linhas:
    | cpf            | Requirements |
    | 123.456.789-00 | <conceito>   |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema recusa a importação
And exibe uma mensagem de erro sobre uma ou mais notas inválidas
And nenhuma nota da turma "ESS - (2026/1)" foi alterada

Examples:
    | conceito |
    | XYZ      |
    | MAA      |
    | M        |

Scenario: Tentativa de importação com nota numérica em uma turma que avalia por conceitos
Given seleciono a planilha "notas.csv" com as linhas:
    | cpf            | Requirements |
    | 123.456.789-00 | 8            |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema recusa a importação
And exibe uma mensagem de erro informando que a nota não corresponde ao modelo de avaliação da turma
And nenhuma nota da turma "ESS - (2026/1)" foi alterada

Scenario: Tentativa de importação com meta inexistente
Given seleciono a planilha "notas.csv" com as linhas:
    | cpf            | Física |
    | 123.456.789-00 | MA     |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema recusa a importação
And exibe uma mensagem de erro informando que a meta "Física" não existe
And nenhuma nota da turma "ESS - (2026/1)" foi alterada

Scenario: Tentativa de importação com o mesmo aluno repetido na planilha
Given seleciono a planilha "notas.csv" com as linhas:
    | cpf            | Requirements |
    | 123.456.789-00 | MA           |
    | 123.456.789-00 | MPA          |
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema recusa a importação
And exibe uma mensagem de erro informando que o aluno com CPF "123.456.789-00" aparece mais de uma vez na planilha
And nenhuma nota da turma "ESS - (2026/1)" foi alterada

Scenario: Tentativa de importação de arquivo maior que o limite
Given seleciono uma planilha .csv com mais de 1MB
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema recusa a importação
And exibe uma mensagem de erro informando que a planilha é grande demais
And nenhuma nota da turma "ESS - (2026/1)" foi alterada

Scenario Outline: Tentativa de importação de planilha vazia
Given seleciono uma planilha .csv <conteudo>
When solicito o preenchimento da tabela da turma "ESS - (2026/1)"
Then o sistema recusa a importação
And exibe uma mensagem de erro informando que a planilha está vazia
And nenhuma nota da turma "ESS - (2026/1)" foi alterada

Examples:
    | conteudo               |
    | sem nenhum conteúdo    |
    | apenas com o cabeçalho |
