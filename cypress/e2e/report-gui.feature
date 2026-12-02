@report-gui
Feature: Class Report
    As a professor
    I want to see the performance report of one of my classes
    So that I can identify academic outcomes and difficulties by learning goal and reflect on my teaching method.

Scenario: Successful generation of class report with student performance metrics
    Given the class "ESS 2026.2" has the following students and academic statuses:
        | student     | final grade | status        |
        | Ana Souza   | 3.0         | Not Approved  |
        | João Silva  | 8.5         | Approved      |
        | Maria Costa | 7.0         | Approved      |
        | Pedro Alves | 5.0         | In Final Exam |
    And I am at the "Classes" page
    When I view the performance report for class "ESS 2026.2"
    Then I should see the performance report for class "ESS 2026.2"
    And the report should display the students by status:
        | status            | students | percentage |
        | Approved          | 2        | 50%        |
        | In Final Exam     | 1        | 25%        |
        | Approved at Final | 0        | 0%         |
        | Not Approved      | 1        | 25%        |
    And the report should list the students with their final grades and statuses:
        | student     | final grade | status        |
        | Ana Souza   | 3.0         | Not Approved  |
        | João Silva  | 8.5         | Approved      |
        | Maria Costa | 7.0         | Approved      |
        | Pedro Alves | 5.0         | In Final Exam |

Scenario: Attempt to view report for a class with no graded students
    Given the class "ESS 2026.1" has no student grades recorded in the system
    And I am at the "Classes" page
    When I view the performance report for class "ESS 2026.1"
    Then I should see the error message "Relatório de desempenho indisponível para turmas sem notas registradas"
    And I do not see the performance report for class "ESS 2026.1"

Scenario: Change the visualization chart format for the class performance report
    Given the class "ESS 2026.2" has the following students and academic statuses:
        | student     | final grade | status        |
        | Ana Souza   | 3.0         | Not Approved  |
        | João Silva  | 8.5         | Approved      |
        | Maria Costa | 7.0         | Approved      |
        | Pedro Alves | 5.0         | In Final Exam |
    And I am at the "Classes" page
    And I am viewing the performance report for class "ESS 2026.2" as a "bar chart"
    When I request to view the performance report as a "pie chart"
    Then I should see the performance report displayed as a "pie chart"
    And the chart should represent the students by status as:
        | status            | students | percentage |
        | Approved          | 2        | 50%        |
        | In Final Exam     | 1        | 25%        |
        | Approved at Final | 0        | 0%         |
        | Not Approved      | 1        | 25%        |

Rule: Viewing and filtering a class performance report

    Background:
        Given the class "ESS 2026.2" has the following students and academic statuses:
            | student     | final grade | status            |
            | Ana Souza   | 3.0         | Not Approved      |
            | João Silva  | 8.0         | Approved          |
            | Maria Costa | 8.0         | Approved          |
            | Pedro Alves | 5.0         | In Final Exam     |
            | Bruno Melo  | 6.0         | Approved at Final |
        And I am at the "Classes" page

    Scenario: View the class summary and default status table
        When I view the performance report for class "ESS 2026.2"
        Then I should see the performance report for class "ESS 2026.2"
        And the report summary should show 5 enrolled students
        And the student table should display the class average 6.0 as its first row
        And the class average should not be displayed in the report summary
        And the class average row should be visually highlighted
        And I should see the performance report displayed as a "table"
        And the report should display the students by status:
            | status            | students | percentage |
            | Approved          | 2        | 40%        |
            | In Final Exam     | 1        | 20%        |
            | Approved at Final | 1        | 20%        |
            | Not Approved      | 1        | 20%        |
        And the report should show its generation date and time as "2026-11-20T14:30:00.000Z"
        And the student filter should be "All students"
        And the student list should show 5 of 5 students

    Scenario: View performance metrics for each learning goal
        Given the class "ESS 2026.2" has the following performance metrics by goal:
            | goal         | average | MANA | MPA | MA | evaluated students |
            | Requirements | 6.5     | 1    | 1   | 2  | 4                  |
            | Design       | 8.0     | 0    | 2   | 3  | 5                  |
        When I view the performance report for class "ESS 2026.2"
        Then the report should display the performance by goal:
            | goal         | average | MANA | MPA | MA | evaluated students |
            | Requirements | 6.5     | 1    | 1   | 2  | 4                  |
            | Design       | 8.0     | 0    | 2   | 3  | 5                  |

    Scenario: View a report without performance metrics by goal
        Given the class "ESS 2026.2" has no performance metrics by goal available
        When I view the performance report for class "ESS 2026.2"
        Then I should see the performance report for class "ESS 2026.2"
        And the performance by goal section should show "No evaluations recorded for this class"
        And no performance by goal table should be displayed
        And the student list should show 5 of 5 students

    Scenario: Switch from the default table to a bar chart
        Given I am viewing the performance report for class "ESS 2026.2" as a "table"
        When I request to view the performance report as a "bar chart"
        Then I should see the performance report displayed as a "bar chart"
        And the chart should represent the students by status as:
            | status            | students | percentage |
            | Approved          | 2        | 40%        |
            | In Final Exam     | 1        | 20%        |
            | Approved at Final | 1        | 20%        |
            | Not Approved      | 1        | 20%        |
        And the status table should not be displayed

    Scenario: Return from a pie chart to the status table
        Given I am viewing the performance report for class "ESS 2026.2" as a "pie chart"
        When I request to view the performance report as a "table"
        Then I should see the performance report displayed as a "table"
        And the report should display the students by status:
            | status            | students | percentage |
            | Approved          | 2        | 40%        |
            | In Final Exam     | 1        | 20%        |
            | Approved at Final | 1        | 20%        |
            | Not Approved      | 1        | 20%        |

    Scenario Outline: Filter students by academic status
        Given I am viewing the performance report for class "ESS 2026.2" as a "table"
        When I filter the students by "<status>"
        Then the student list should contain exactly "<students>"
        And the student list should show <count> of 5 students
        And the report summary should show 5 enrolled students
        And the student table should display the class average 6.0 as its first row

        Examples:
            | status            | students               | count |
            | Approved          | João Silva, Maria Costa | 2     |
            | In Final Exam     | Pedro Alves            | 1     |
            | Approved at Final | Bruno Melo             | 1     |
            | Not Approved      | Ana Souza              | 1     |

    Scenario: Filter students with grades below the class average
        Given I am viewing the performance report for class "ESS 2026.2" as a "table"
        When I filter the students by "Below class average"
        Then the report should list the students with their final grades and statuses:
            | student     | final grade | status        |
            | Ana Souza   | 3.0         | Not Approved  |
            | Pedro Alves | 5.0         | In Final Exam |
        And the student list should show 2 of 5 students
        And the report summary should show 5 enrolled students
        And the student table should display the class average 6.0 as its first row

    Scenario Outline: Filter students with final grades below a specified threshold
        Given I am viewing the performance report for class "ESS 2026.2" as a "table"
        And I have selected the student filter "Final grade below..."
        When I enter "<threshold>" as the grade threshold
        Then the student list should contain exactly "<students>"
        And the student list should show <count> of 5 students
        And the student table should display the class average 6.0 as its first row

        Examples:
            | threshold | students                                                   | count |
            | 5         | Ana Souza                                                  | 1     |
            | 5.5       | Ana Souza, Pedro Alves                                     | 2     |
            | 10        | Ana Souza, João Silva, Maria Costa, Pedro Alves, Bruno Melo | 5     |

    Scenario: Filter students with no matching results
        Given I am viewing the performance report for class "ESS 2026.2" as a "table"
        And I have selected the student filter "Final grade below..."
        When I enter "0" as the grade threshold
        Then the student list should show 0 of 5 students
        And the students section should show "No students match this filter"
        And no student rows should be displayed
        And the student table should display the class average 6.0 as its first row

    Scenario Outline: Enter an invalid grade threshold
        Given I am viewing the performance report for class "ESS 2026.2" as a "table"
        And I have selected the student filter "Final grade below..."
        When I enter "<threshold>" as the grade threshold
        Then the students section should show "Enter a grade between 0 and 10. No grade filter applied."
        And the student list should contain exactly "Ana Souza, João Silva, Maria Costa, Pedro Alves, Bruno Melo"
        And the student list should show 5 of 5 students
        And the student table should display the class average 6.0 as its first row

        Examples:
            | threshold |
            | -1        |
            | 11        |

    Scenario: Clear an invalid threshold and recover the filter
        Given I am viewing the performance report for class "ESS 2026.2" as a "table"
        And I have selected the student filter "Final grade below..."
        And I have entered "11" as the grade threshold
        When I clear the grade threshold
        Then the grade threshold should be empty
        And the threshold validation message should not be displayed
        And the student list should contain exactly "Ana Souza, João Silva, Maria Costa, Pedro Alves, Bruno Melo"
        And the student list should show 5 of 5 students

    Scenario: Restore the complete list after filtering by threshold
        Given I am viewing the performance report for class "ESS 2026.2" as a "table"
        And I have selected the student filter "Final grade below..."
        And I have entered "5" as the grade threshold
        When I filter the students by "All students"
        Then the student list should contain exactly "Ana Souza, João Silva, Maria Costa, Pedro Alves, Bruno Melo"
        And the student list should show 5 of 5 students
        And the grade threshold field should not be displayed
        When I filter the students by "Final grade below..."
        Then the grade threshold should be empty
        And the student list should show 5 of 5 students

    Scenario Outline: Close the performance report and return focus to the class
        Given I am viewing the performance report for class "ESS 2026.2" as a "table"
        When I close the performance report using "<method>"
        Then I do not see the performance report for class "ESS 2026.2"
        And I should remain at the "Classes" page
        And the Report button for class "ESS 2026.2" should have focus

        Examples:
            | method       |
            | Close button |
            | Escape       |

    Scenario: Display a loading state before the report is available
        Given the performance report for class "ESS 2026.2" is not immediately available
        When I view the performance report for class "ESS 2026.2"
        Then the report should show "Loading report..."
        And no report summary should be displayed
        When the requested performance report becomes available
        Then I should see the performance report for class "ESS 2026.2"
        And the loading message should no longer be displayed
        And the report summary should show 5 enrolled students
        And the student table should display the class average 6.0 as its first row

Rule: Special cases of the report interface

    Scenario: View a pie chart when every student has the same status
        Given the class "ESS 2026.2" has the following students and academic statuses:
            | student     | final grade | status   |
            | João Silva  | 8.0         | Approved |
            | Maria Costa | 9.0         | Approved |
        And I am at the "Classes" page
        And I am viewing the performance report for class "ESS 2026.2" as a "table"
        When I request to view the performance report as a "pie chart"
        Then I should see the performance report displayed as a "pie chart"
        And the chart should represent the students by status as:
            | status            | students | percentage |
            | Approved          | 2        | 100%       |
            | In Final Exam     | 0        | 0%         |
            | Approved at Final | 0        | 0%         |
            | Not Approved      | 0        | 0%         |

    Scenario: Filter below the class average when every student equals it
        Given the class "ESS 2026.2" has the following students and academic statuses:
            | student     | final grade | status   |
            | João Silva  | 8.0         | Approved |
            | Maria Costa | 8.0         | Approved |
        And I am at the "Classes" page
        And I am viewing the performance report for class "ESS 2026.2" as a "table"
        When I filter the students by "Below class average"
        Then the student list should show 0 of 2 students
        And no student rows should be displayed
        And the student table should display the class average 8.0 as its first row
        And the students section should show "No students below the class average"

    Scenario: Do not display a pie chart for an incomplete status distribution
        Given the class "ESS 2026.2" has the following students and academic statuses:
            | student     | final grade | status   |
            | João Silva  | 8.0         | Approved |
            | Maria Costa | 8.0         | Approved |
        And the report for class "ESS 2026.2" indicates 3 enrolled students
        And I am at the "Classes" page
        And I am viewing the performance report for class "ESS 2026.2" as a "table"
        When I request to view the performance report as a "pie chart"
        Then the status section should show "Status counts do not match the number of enrolled students. Pie chart is unavailable."
        And no pie chart should be displayed
