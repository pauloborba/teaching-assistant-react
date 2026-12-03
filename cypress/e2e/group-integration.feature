@group-integration
Feature: Integrated spreadsheet import, report, comparison and correlation
  As a professor
  I want to use the four features on the same academic data
  So that changes to imported students' evaluations are reflected in all analytics

  Scenario: Import students and observe consistent analytics before and after an evaluation change
    Given an isolated application with three empty classes of the same topic
    When I import three students into each class using CSV and XLSX through the student interface
    And I record the six learning goal evaluations through the evaluation interface
    Then the group reports and comparison should show:
      | period | average | approved | inFinal | failed | design         | grades    | statuses                     |
      | 2025.1 | 0       | 0        | 0       | 3      | MANA,MANA,MANA | 0,0,0     | FAILED,FAILED,FAILED         |
      | 2025.2 | 4.89    | 1        | 1       | 1      | MANA,MPA,MA    | 0,4.67,10 | FAILED,IN_FINAL,APPROVED     |
      | 2026.1 | 10      | 3        | 0       | 0      | MA,MA,MA       | 10,10,10  | APPROVED,APPROVED,APPROVED   |
    And the group correlation should show 1 for Requirements and Design across 3 classes
    When I change Design to MA for the first class and MANA for the last class through the evaluation interface
    Then the group reports and comparison should show:
      | period | average | approved | inFinal | failed | design      | grades          | statuses                    |
      | 2025.1 | 1.67    | 0        | 0       | 3      | MA,MA,MA    | 1.67,1.67,1.67 | FAILED,FAILED,FAILED        |
      | 2025.2 | 4.89    | 1        | 1       | 1      | MANA,MPA,MA | 0,4.67,10      | FAILED,IN_FINAL,APPROVED    |
      | 2026.1 | 8.33    | 3        | 0       | 0      | MANA,MANA,MANA | 8.33,8.33,8.33 | APPROVED,APPROVED,APPROVED |
    And the group correlation should show -1 for Requirements and Design across 3 classes
    And all imported students should retain their identities and class enrollments
