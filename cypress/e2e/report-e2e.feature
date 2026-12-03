@report-e2e
Feature: Integrated class performance report
  As a professor
  I want to consult real class performance results
  So that I can identify academic outcomes and learning difficulties

  Scenario: Read real statistics and filter the students of the selected class
    Given the integrated report has class "ESS 2026.2" with these enrollments:
      | studentId   | name        | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza   | 2.5         | -          | false           |
      | 90000000002 | João Silva  | 8.5         | -          | false           |
      | 90000000003 | Maria Costa | 7.0         | -          | false           |
      | 90000000004 | Pedro Alves | 5.0         | -          | false           |
      | 90000000005 | Bruno Melo  | 5.0         | 6.0        | false           |
    And the integrated report has class "Other 2026.2" with these enrollments:
      | studentId   | name      | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza | 10          | -          | false           |
    And the integrated report has these grades for class "ESS 2026.2":
      | studentId   | goal         | grade |
      | 90000000001 | Requirements | MANA  |
      | 90000000002 | Requirements | MA    |
      | 90000000003 | Requirements | MA    |
      | 90000000004 | Requirements | MPA   |
      | 90000000001 | Design       | MPA   |
      | 90000000002 | Design       | MA    |
      | 90000000003 | Design       | MA    |
      | 90000000004 | Design       | MPA   |
      | 90000000005 | Design       | MA    |
    When I open the integrated report for class "ESS 2026.2"
    Then the integrated report request should return 200
    And the integrated report should display 5 enrolled students and class average "5.8" in the first student row
    And the integrated status table should contain exactly:
      | status            | count | percentage |
      | Approved          | 2     | 40%        |
      | In Final Exam     | 1     | 20%        |
      | Approved at Final | 1     | 20%        |
      | Not Approved      | 1     | 20%        |
    And the integrated goal table should contain exactly:
      | goal         | average | MANA | MPA | MA | evaluatedStudents |
      | Requirements | 6.8     | 1    | 1   | 2  | 4                 |
      | Design       | 8.8     | 0    | 2   | 3  | 5                 |
    And the integrated student list should contain exactly:
      | student     | grade | status            |
      | Ana Souza   | 2.5   | Not Approved      |
      | João Silva  | 8.5   | Approved          |
      | Maria Costa | 7.0   | Approved          |
      | Pedro Alves | 5.0   | In Final Exam     |
      | Bruno Melo  | 6.0   | Approved at Final |
    And the integrated report should display the generation time returned by the server
    When I select the integrated report view "pie"
    Then the integrated pie chart should contain exactly:
      | status         | count | percentage |
      | APPROVED       | 2     | 40%        |
      | IN_FINAL       | 1     | 20%        |
      | APPROVED_FINAL | 1     | 20%        |
      | FAILED         | 1     | 20%        |
    When I select the integrated student filter "Below class average"
    Then the integrated student list should contain exactly:
      | student     | grade | status        |
      | Ana Souza   | 2.5   | Not Approved  |
      | Pedro Alves | 5.0   | In Final Exam |
    And the integrated report should display 5 enrolled students and class average "5.8" in the first student row
    And the integrated filter count should be "Showing 2 of 5"
    And the integrated report queries should not have changed the stored academic data

  Scenario: Report a partially evaluated class without labelling an unevaluated student as failed
    Given the integrated report has class "ESS 2026.2" with these enrollments:
      | studentId   | name        | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza   | 8.0         | -          | false           |
      | 90000000002 | João Silva  | 5.0         | -          | false           |
      | 90000000003 | Maria Costa | -           | -          | false           |
    When I open the integrated report for class "ESS 2026.2"
    Then the integrated report request should return 200
    And the integrated report should display 3 enrolled students and class average "6.5" in the first student row
    And the integrated status table should contain exactly:
      | status            | count | percentage |
      | Approved          | 1     | 33%        |
      | In Final Exam     | 1     | 33%        |
      | Approved at Final | 0     | 0%         |
      | Not Approved      | 0     | 0%         |
    And the integrated student list should contain exactly:
      | student    | grade | status        |
      | Ana Souza  | 8.0   | Approved      |
      | João Silva | 5.0   | In Final Exam |
    And the integrated filter count should be "Showing 2 of 2"
    When I select the integrated report view "pie"
    Then the integrated pie chart should be unavailable with the message "Status counts do not match the number of enrolled students. Pie chart is unavailable."
    And the integrated report queries should not have changed the stored academic data

  Scenario: Propagate the no-grades error and recover by opening a class with a real zero grade
    Given the integrated report has class "ESS 2026.1" with these enrollments:
      | studentId   | name      | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza | -           | -          | false           |
    And the integrated report has class "ESS 2026.2" with these enrollments:
      | studentId   | name      | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza | 0           | -          | false           |
    When I open the integrated report for class "ESS 2026.1"
    Then the integrated report request should return 400
    And the integrated report should be closed with the error "Relatório de desempenho indisponível para turmas sem notas registradas"
    When I open the integrated report for class "ESS 2026.2"
    Then the integrated report request should return 200
    And the integrated report should display 1 enrolled students and class average "0.0" in the first student row
    And the integrated student list should contain exactly:
      | student   | grade | status       |
      | Ana Souza | 0.0   | Not Approved |
    And the integrated report should have no visible error
    And the integrated report queries should not have changed the stored academic data

  Scenario: Reopen a report after changing a recorded evaluation through the application
    Given the integrated report has class "ESS 2026.2" with these enrollments:
      | studentId   | name      | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza | -           | -          | false           |
    And the integrated report has these grades for class "ESS 2026.2":
      | studentId   | goal                     | grade |
      | 90000000001 | Requirements             | MA    |
      | 90000000001 | Configuration Management | MA    |
      | 90000000001 | Project Management       | MA    |
      | 90000000001 | Design                   | MA    |
      | 90000000001 | Tests                    | MA    |
      | 90000000001 | Refactoring              | MA    |
    When I open the integrated report for class "ESS 2026.2"
    Then the integrated report request should return 200
    And the integrated report should display 1 enrolled students and class average "10.0" in the first student row
    And the integrated goal table should include the row "Design" with average "10.0", MANA 0, MPA 0, MA 1 and 1 evaluated students
    And the integrated report queries should not have changed the stored academic data
    When I close the integrated report
    And I change the evaluation of "Ana Souza" in "Design" to "MANA" in class "ESS 2026.2" through the application
    And I open the integrated report for class "ESS 2026.2"
    Then the integrated report request should return 200
    And the integrated report should display 1 enrolled students and class average "8.3" in the first student row
    And the integrated goal table should include the row "Design" with average "0.0", MANA 1, MPA 0, MA 0 and 1 evaluated students
    And the integrated student list should contain exactly:
      | student   | grade | status   |
      | Ana Souza | 8.3   | Approved |
    And the integrated report queries should not have changed the stored academic data
