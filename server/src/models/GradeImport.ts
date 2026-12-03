import type { Class } from './Class';
import type { Enrollment } from './Enrollment';
import type { EvaluationGrade } from './Evaluation';
import { isNumericModel } from './AverageCalculationSpecification';
import { cleanCPF, formatCPF, isCleanCPFValid } from './CPF';
import { DomainError } from './DomainError';
import { EVALUATION_GOALS, isGrade, isNumericGrade } from './Evaluation';
import { parseCsv } from './Csv';

/** Header of the column that identifies the student. */
export const CPF_COLUMN = 'cpf';

/** Columns that may be present for the professor's convenience and are not read. */
const IGNORED_COLUMNS = ['nome', 'name'];

/** Largest number of problems spelled out in an error message. */
const MAX_REPORTED_PROBLEMS = 5;

/** A decimal number written with a dot or a comma ("7.5" or "7,5"), without sign. */
const NUMBER_FORMAT = /^\d+([.,]\d+)?$/;

/** What an import changed. */
export interface GradeImportResult {
  gradesImported: number;
  studentsUpdated: number;
}

interface GoalColumn {
  index: number;
  goal: string;
}

interface GradeUpdate {
  enrollment: Enrollment;
  goal: string;
  grade: EvaluationGrade;
}

/**
 * Reads a grade typed in a spreadsheet cell: a concept (MA, MPA or MANA, in
 * any case) or a number from 0 to 10 whose decimal separator may be a dot or
 * a comma. Which of the two the class takes is checked apart, by the class.
 * @returns the grade, or null when the text is not a valid grade
 */
export function parseGrade(text: string): EvaluationGrade | null {
  const concept = text.toUpperCase();
  if (isGrade(concept)) {
    return concept;
  }
  if (!NUMBER_FORMAT.test(text)) {
    return null;
  }
  const value = Number(text.replace(',', '.'));
  return isNumericGrade(value) ? value : null;
}

/**
 * Fills the grades of a class from a spreadsheet in CSV format.
 *
 * The first line names the columns: "cpf" and one column per learning goal
 * (e.g. Requirements, Design), in any order. Each following line holds the
 * grades of one enrolled student: concepts (MA, MPA, MANA) in a class that
 * grades with concepts, numbers in a class with a numeric model. An empty
 * cell keeps the grade the student already has, and a filled one replaces it.
 *
 * The import is all or nothing: the whole spreadsheet is checked before any
 * grade is recorded, so a refused import leaves the class untouched.
 *
 * @throws DomainError when the spreadsheet or any of its grades is refused
 */
export function importGrades(classObj: Class, csvText: string): GradeImportResult {
  const records = parseCsv(csvText);
  const [header, ...rows] = records;
  if (!header || rows.length === 0) {
    throw new DomainError('The spreadsheet is empty');
  }

  const { cpfIndex, goalColumns } = readHeader(header.fields);
  const validGrades = describeValidGrades(classObj);
  const problems: string[] = [];
  const updates: GradeUpdate[] = [];
  const seenCpfs = new Set<string>();

  for (const { line, fields } of rows) {
    if (fields.length !== header.fields.length) {
      problems.push(`line ${line}: expected ${header.fields.length} columns but found ${fields.length}`);
      continue;
    }
    const typedCpf = fields[cpfIndex];
    const cpf = cleanCPF(typedCpf);
    if (!isCleanCPFValid(cpf)) {
      problems.push(`line ${line}: invalid CPF "${typedCpf}"`);
      continue;
    }
    const shownCpf = formatCPF(cpf);
    if (seenCpfs.has(cpf)) {
      problems.push(`line ${line}: CPF ${shownCpf} appears more than once`);
      continue;
    }
    seenCpfs.add(cpf);
    const enrollment = classObj.findEnrollmentByStudentCPF(cpf);
    if (!enrollment) {
      problems.push(`line ${line}: CPF ${shownCpf} was not found in the class`);
      continue;
    }
    for (const { index, goal } of goalColumns) {
      const text = fields[index];
      if (text === '') {
        continue; // an empty cell keeps the current grade
      }
      const grade = parseGrade(text);
      if (grade === null) {
        problems.push(`line ${line}: ${goal} has an invalid grade "${text}" (it must be ${validGrades})`);
        continue;
      }
      try {
        classObj.checkGradeCanBeRecorded(grade); // the class knows which kind of grade its model takes
      } catch (error) {
        if (!(error instanceof DomainError)) {
          throw error;
        }
        problems.push(`line ${line}: ${goal}: ${error.message}`);
        continue;
      }
      updates.push({ enrollment, goal, grade });
    }
  }

  if (problems.length > 0) {
    throw new DomainError(summarize(problems));
  }
  if (updates.length === 0) {
    throw new DomainError('The spreadsheet has no grades to import');
  }

  for (const { enrollment, goal, grade } of updates) {
    enrollment.addOrUpdateEvaluation(goal, grade);
  }
  return {
    gradesImported: updates.length,
    studentsUpdated: new Set(updates.map(update => update.enrollment)).size
  };
}

/** What a grade of the class may be, for the messages. */
function describeValidGrades(classObj: Class): string {
  const model = classObj.getAverageCalculationSpecification().getModel();
  if (model === 'concepts') {
    return 'MA, MPA or MANA';
  }
  if (isNumericModel(model)) {
    return 'a number from 0 to 10';
  }
  return 'MA, MPA, MANA or a number from 0 to 10';
}

/** Finds the CPF column and the goal columns, refusing headers that cannot be read. */
function readHeader(names: string[]): { cpfIndex: number; goalColumns: GoalColumn[] } {
  const cpfIndex = names.findIndex(name => name.toLowerCase() === CPF_COLUMN);
  if (cpfIndex === -1) {
    throw new DomainError(`The column "${CPF_COLUMN}" is required`);
  }

  const goalColumns: GoalColumn[] = [];
  names.forEach((name, index) => {
    if (index === cpfIndex || name === '' || IGNORED_COLUMNS.includes(name.toLowerCase())) {
      return;
    }
    const goal = EVALUATION_GOALS.find(candidate => candidate.toLowerCase() === name.toLowerCase());
    if (!goal) {
      throw new DomainError(`The goal "${name}" does not exist`);
    }
    if (goalColumns.some(column => column.goal === goal)) {
      throw new DomainError(`The goal "${goal}" appears more than once`);
    }
    goalColumns.push({ index, goal });
  });

  if (goalColumns.length === 0) {
    throw new DomainError('The spreadsheet needs at least one goal column');
  }
  return { cpfIndex, goalColumns };
}

/** One message for all the problems found, naming the first ones. */
function summarize(problems: string[]): string {
  const shown = problems.slice(0, MAX_REPORTED_PROBLEMS).join('; ');
  const hidden = problems.length - MAX_REPORTED_PROBLEMS;
  const rest = hidden > 0 ? ` (and ${hidden} more)` : '';
  return `Nothing was imported because the spreadsheet has problems: ${shown}${rest}`;
}
