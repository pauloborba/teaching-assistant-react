@report-service
Feature: Class Performance Report Service
  As a client of the Teaching Assistant API
  I want to retrieve the performance report of a class
  So that I can present its academic outcomes and performance by learning goal.

  # Service scenarios use the real Express application with isolated in-memory data.
  # Use a dedicated service tag: @server currently triggers the unrelated
  # student-management cleanup hook against the live server.
  # Each scenario starts with isolated server state. In enrollment tables, a
  # dash means a null (not calculated) average; false/true are booleans.
  # Default concept points: MANA=0, MPA=7, MA=10; all six goals have weight 1.
  # Expected student and goal tables describe exact sets, regardless of order.
  # The summary table describes required JSON fields; extra fields are allowed
  # to preserve the contract shared with other features.

  Scenario: Retrieve the performance report of a class with all academic statuses
    Given the report service has class "ESS-2026-2" with the following enrollments:
      | studentId   | name        | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza   | 2.5         | -          | false           |
      | 90000000002 | João Silva  | 8.5         | -          | false           |
      | 90000000003 | Maria Costa | 7.0         | -          | false           |
      | 90000000004 | Pedro Alves | 5.0         | -          | false           |
      | 90000000005 | Bruno Melo  | 5.0         | 6.0        | false           |
    And the report service has class "ESS-2026-1" with the following enrollments:
      | studentId   | name        | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza   | 10.0        | -          | false           |
    When I request the report service with GET "/api/classes/ESS-2026-2/report"
    Then the report response status should be 200
    And the report response should include these fields:
      | field              | value      |
      | classId            | ESS-2026-2 |
      | topic              | ESS        |
      | semester           | 2          |
      | year               | 2026       |
      | totalEnrolled      | 5          |
      | studentsAverage    | 5.8        |
      | approvedCount      | 2          |
      | inFinalCount       | 1          |
      | approvedFinalCount | 1          |
      | notApprovedCount   | 1          |
    And the report response should contain exactly these students:
      | studentId   | name        | finalGrade | status         |
      | 90000000001 | Ana Souza   | 2.5        | FAILED         |
      | 90000000002 | João Silva  | 8.5        | APPROVED       |
      | 90000000003 | Maria Costa | 7.0        | APPROVED       |
      | 90000000004 | Pedro Alves | 5.0        | IN_FINAL       |
      | 90000000005 | Bruno Melo  | 6.0        | APPROVED_FINAL |
    And the report response should contain no performance metrics by goal
    And generatedAt in the report response should be an ISO 8601 UTC timestamp within the request interval
    And the stored classes and enrollments should remain unchanged by the report request

  Scenario Outline: Classify a student at academic grade boundaries or with failed attendance
    Given the report service has class "ESS-2026-2" with the following enrollments:
      | studentId   | name      | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza | <before>    | <after>    | <absence>       |
    When I request the report service with GET "/api/classes/ESS-2026-2/report"
    Then the report response status should be 200
    And the report response should contain exactly these students:
      | studentId   | name      | finalGrade | status   |
      | 90000000001 | Ana Souza | <grade>    | <status> |
    And the report response should include these fields:
      | field              | value      |
      | totalEnrolled      | 1          |
      | studentsAverage    | <grade>    |
      | approvedCount      | <approved> |
      | inFinalCount       | <inFinal>  |
      | approvedFinalCount | <passed>   |
      | notApprovedCount   | <failed>   |

    Examples:
      | before | after | absence | grade | status         | approved | inFinal | passed | failed |
      | 0.0    | -     | false   | 0.0   | FAILED         | 0        | 0       | 0      | 1      |
      | 2.99   | -     | false   | 2.99  | FAILED         | 0        | 0       | 0      | 1      |
      | 3.0    | -     | false   | 3.0   | IN_FINAL       | 0        | 1       | 0      | 0      |
      | 6.99   | -     | false   | 6.99  | IN_FINAL       | 0        | 1       | 0      | 0      |
      | 7.0    | -     | false   | 7.0   | APPROVED       | 1        | 0       | 0      | 0      |
      | 5.0    | 4.99  | false   | 4.99  | FAILED         | 0        | 0       | 0      | 1      |
      | 5.0    | 5.0   | false   | 5.0   | APPROVED_FINAL | 0        | 0       | 1      | 0      |
      | 8.0    | -     | true    | 8.0   | FAILED         | 0        | 0       | 0      | 1      |

  Scenario: Retrieve the distribution and average of each evaluated learning goal
    Given the report service has class "ESS-2026-2" with the following enrollments:
      | studentId   | name        | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza   | 2.5         | -          | false           |
      | 90000000002 | João Silva  | 8.5         | -          | false           |
      | 90000000003 | Maria Costa | 7.0         | -          | false           |
      | 90000000004 | Pedro Alves | 5.0         | -          | false           |
      | 90000000005 | Bruno Melo  | 5.0         | 6.0        | false           |
    And class "ESS-2026-2" has these recorded learning goal grades for the report service:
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
    When I request the report service with GET "/api/classes/ESS-2026-2/report"
    Then the report response status should be 200
    And the report response should contain exactly these goal metrics:
      | goal         | averageGrade | MANA | MPA | MA | evaluatedStudents |
      | Requirements | 6.75         | 1    | 1   | 2  | 4                 |
      | Design       | 8.8          | 0    | 2   | 3  | 5                 |
    And the report response should include these fields:
      | field              | value |
      | totalEnrolled      | 5     |
      | studentsAverage    | 5.8   |
      | approvedCount      | 2     |
      | inFinalCount       | 1     |
      | approvedFinalCount | 1     |
      | notApprovedCount   | 1     |

  Scenario: Calculate a report from complete concept grades when stored averages are unavailable
    Given the report service has class "ESS-2026-2" with the following enrollments:
      | studentId   | name      | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza | -           | -          | false           |
    And class "ESS-2026-2" has these recorded learning goal grades for the report service:
      | studentId   | goal                     | grade |
      | 90000000001 | Requirements             | MA    |
      | 90000000001 | Configuration Management | MA    |
      | 90000000001 | Project Management       | MPA   |
      | 90000000001 | Design                   | MPA   |
      | 90000000001 | Tests                    | MPA   |
      | 90000000001 | Refactoring              | MANA  |
    When I request the report service with GET "/api/classes/ESS-2026-2/report"
    Then the report response status should be 200
    And the report response should contain exactly these students:
      | studentId   | name      | finalGrade | status   |
      | 90000000001 | Ana Souza | 6.83       | IN_FINAL |
    And the report response should include these fields:
      | field              | value |
      | totalEnrolled      | 1     |
      | studentsAverage    | 6.83  |
      | approvedCount      | 0     |
      | inFinalCount       | 1     |
      | approvedFinalCount | 0     |
      | notApprovedCount   | 0     |
    And the stored classes and enrollments should remain unchanged by the report request

  # Proposed domain rule: goal metrics use the class's configured concept
  # points, not a separate fixed conversion. No comparison metric is changed.
  Scenario: Respect custom concept points and learning goal weights
    Given the report service has class "ESS-2026-2" with the following enrollments:
      | studentId   | name      | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza | -           | -          | false           |
    And class "ESS-2026-2" uses these concept points for the report service:
      | grade | points |
      | MANA  | 0      |
      | MPA   | 5      |
      | MA    | 10     |
    And class "ESS-2026-2" uses these goal weights for the report service:
      | goal                     | weight |
      | Requirements             | 2      |
      | Configuration Management | 1      |
      | Project Management       | 1      |
      | Design                   | 1      |
      | Tests                    | 1      |
      | Refactoring              | 1      |
    And class "ESS-2026-2" has these recorded learning goal grades for the report service:
      | studentId   | goal                     | grade |
      | 90000000001 | Requirements             | MA    |
      | 90000000001 | Configuration Management | MPA   |
      | 90000000001 | Project Management       | MPA   |
      | 90000000001 | Design                   | MPA   |
      | 90000000001 | Tests                    | MPA   |
      | 90000000001 | Refactoring              | MPA   |
    When I request the report service with GET "/api/classes/ESS-2026-2/report"
    Then the report response status should be 200
    And the report response should contain exactly these students:
      | studentId   | name      | finalGrade | status   |
      | 90000000001 | Ana Souza | 6.43       | IN_FINAL |
    And the report response should include these fields:
      | field              | value |
      | totalEnrolled      | 1     |
      | studentsAverage    | 6.43  |
      | approvedCount      | 0     |
      | inFinalCount       | 1     |
      | approvedFinalCount | 0     |
      | notApprovedCount   | 0     |
    And the report response should contain exactly these goal metrics:
      | goal                     | averageGrade | MANA | MPA | MA | evaluatedStudents |
      | Requirements             | 10           | 0    | 0   | 1  | 1                 |
      | Configuration Management | 5            | 0    | 1   | 0  | 1                 |
      | Project Management       | 5            | 0    | 1   | 0  | 1                 |
      | Design                   | 5            | 0    | 1   | 0  | 1                 |
      | Tests                    | 5            | 0    | 1   | 0  | 1                 |
      | Refactoring              | 5            | 0    | 1   | 0  | 1                 |

  # Proposed compatibility-preserving rule: ungraded students without an
  # absence failure count as enrolled, but have no academic result to report.
  Scenario: Do not treat a student without academic data as a failed student
    Given the report service has class "ESS-2026-2" with the following enrollments:
      | studentId   | name        | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza   | 8.0         | -          | false           |
      | 90000000002 | João Silva  | 5.0         | -          | false           |
      | 90000000003 | Maria Costa | -           | -          | false           |
    When I request the report service with GET "/api/classes/ESS-2026-2/report"
    Then the report response status should be 200
    And the report response should include these fields:
      | field              | value |
      | totalEnrolled      | 3     |
      | studentsAverage    | 6.5   |
      | approvedCount      | 1     |
      | inFinalCount       | 1     |
      | approvedFinalCount | 0     |
      | notApprovedCount   | 0     |
    And the report response should contain exactly these students:
      | studentId   | name       | finalGrade | status   |
      | 90000000001 | Ana Souza  | 8.0        | APPROVED |
      | 90000000002 | João Silva | 5.0        | IN_FINAL |
    And the stored classes and enrollments should remain unchanged by the report request

  Scenario: Reject a report request for an empty class
    Given the report service has an empty class "ESS-2026-2"
    When I request the report service with GET "/api/classes/ESS-2026-2/report"
    Then the report response status should be 400
    And the report response should be exactly the JSON error "Relatório de desempenho indisponível para turmas sem notas registradas"
    And the stored classes and enrollments should remain unchanged by the report request

  Scenario: Reject a report request for a class without registered grades
    Given the report service has class "ESS-2026-2" with the following enrollments:
      | studentId   | name       | beforeFinal | afterFinal | failedByAbsence |
      | 90000000001 | Ana Souza  | -           | -          | false           |
      | 90000000002 | João Silva | -           | -          | false           |
    When I request the report service with GET "/api/classes/ESS-2026-2/report"
    Then the report response status should be 400
    And the report response should be exactly the JSON error "Relatório de desempenho indisponível para turmas sem notas registradas"
    And the stored classes and enrollments should remain unchanged by the report request

  Scenario: Reject a report request for an unknown class
    Given the report service has no class "ESS-2026-2"
    When I request the report service with GET "/api/classes/ESS-2026-2/report"
    Then the report response status should be 404
    And the report response should be exactly the JSON error "Class not found"
    And the stored classes and enrollments should remain unchanged by the report request

  # Open domain questions (not acceptance criteria yet):
  # - Partial concept grades without a stored average: is a provisional average
  #   an academic result? The reference Report currently calculates one.
  # - An absence failure without any numeric grade: availability of the report
  #   and how to express the missing numeric grade in a mixed class.
  # - Precision of classification at boundaries after rounding computed grades.
  # Comparison-specific counts are not constrained by this feature.
