import { Class } from '../models/Class';
import { Student } from '../models/Student';
import { AverageCalculationSpecification, DEFAULT_AVERAGE_CALCULATION_SPECIFICATION } from '../models/AverageCalculationSpecification';
import { DomainError } from '../models/DomainError';
import { importGrades, parseGrade } from '../models/GradeImport';

const ROBERTO_CPF = '12345678900';
const CARLOS_CPF = '11144477735';

/** The class needs both averages, whatever its model. */
const AVERAGES = { minimumAverageToPass: 7, minimumAverageForFinalExam: 3 };

/** A class with two students: grading with concepts, with numbers, or with no model defined. */
function newClass(model: 'concepts' | 'simple' | 'none' = 'concepts'): Class {
  const specification = model === 'none'
    ? DEFAULT_AVERAGE_CALCULATION_SPECIFICATION
    : AverageCalculationSpecification.forModel(model, AVERAGES);
  const classObj = new Class('ESS', 1, 2026, specification);
  classObj.addEnrollment(new Student('Roberto', ROBERTO_CPF, 'roberto@example.com'));
  classObj.addEnrollment(new Student('Carlos', CARLOS_CPF, 'carlos@example.com'));
  return classObj;
}

const gradeOf = (classObj: Class, cpf: string, goal: string) =>
  classObj.findEnrollmentByStudentCPF(cpf)!.getEvaluations().find(evaluation => evaluation.getGoal() === goal)?.getGrade();

const refusal = (classObj: Class, csv: string): string => {
  try {
    importGrades(classObj, csv);
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    return (error as Error).message;
  }
  throw new Error('the import was expected to be refused');
};

describe('parseGrade', () => {
  it.each([['MA', 'MA'], ['MPA', 'MPA'], ['MANA', 'MANA'], ['ma', 'MA'], ['Mpa', 'MPA'], ['mana', 'MANA']])(
    'reads the concept "%s" as %s', (text, expected) => {
      expect(parseGrade(text)).toBe(expected);
    });

  it.each([['0', 0], ['10', 10], ['8.5', 8.5], ['7,5', 7.5], ['09', 9]])('reads the number "%s"', (text, expected) => {
    expect(parseGrade(text)).toBe(expected);
  });

  it.each(['', 'abc', 'M', 'MAA', 'M A', 'MA.', '8a', '-1', '10.1', '10,5', '11', '1e1', 'Infinity', '7,', ',5', '1.2.3'])(
    'refuses "%s"', text => {
      expect(parseGrade(text)).toBeNull();
    });
});

describe('importGrades', () => {
  it('fills one concept per goal column of each student', () => {
    const classObj = newClass();
    const result = importGrades(classObj,
      'cpf,Requirements,Design\n123.456.789-00,MA,MPA\n111.444.777-35,MANA,MA');

    expect(result).toEqual({ gradesImported: 4, studentsUpdated: 2 });
    expect(gradeOf(classObj, ROBERTO_CPF, 'Requirements')).toBe('MA');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBe('MPA');
    expect(gradeOf(classObj, CARLOS_CPF, 'Requirements')).toBe('MANA');
    expect(gradeOf(classObj, CARLOS_CPF, 'Design')).toBe('MA');
  });

  it('reads a semicolon separated spreadsheet', () => {
    const classObj = newClass();
    importGrades(classObj, 'cpf;Tests\n123.456.789-00;MPA');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Tests')).toBe('MPA');
  });

  it('accepts a CPF without punctuation', () => {
    const classObj = newClass();
    importGrades(classObj, 'cpf,Design\n12345678900,MA');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBe('MA');
  });

  it('accepts the concepts in any case', () => {
    const classObj = newClass();
    importGrades(classObj, 'cpf,Requirements,Design,Tests\n123.456.789-00,ma,Mpa,mana');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Requirements')).toBe('MA');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBe('MPA');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Tests')).toBe('MANA');
  });

  it('accepts the columns in any order, in any case, and ignores a name column', () => {
    const classObj = newClass();
    importGrades(classObj, 'Nome,DESIGN,CPF\nRoberto,MA,123.456.789-00');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBe('MA');
  });

  it('replaces the grades the student already has', () => {
    const classObj = newClass();
    classObj.findEnrollmentByStudentCPF(ROBERTO_CPF)!.addOrUpdateEvaluation('Requirements', 'MANA');
    importGrades(classObj, 'cpf,Requirements\n123.456.789-00,MA');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Requirements')).toBe('MA');
  });

  it('keeps the grades of goals without a column and of empty cells', () => {
    const classObj = newClass();
    const roberto = classObj.findEnrollmentByStudentCPF(ROBERTO_CPF)!;
    roberto.addOrUpdateEvaluation('Design', 'MPA');
    roberto.addOrUpdateEvaluation('Tests', 'MANA');
    const result = importGrades(classObj, 'cpf,Requirements,Tests\n123.456.789-00,MA,');

    expect(result.gradesImported).toBe(1);
    expect(gradeOf(classObj, ROBERTO_CPF, 'Requirements')).toBe('MA');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBe('MPA');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Tests')).toBe('MANA');
  });

  describe('in a class with a numeric model', () => {
    it('takes numbers with a dot or a comma, and the limits 0 and 10', () => {
      const classObj = newClass('simple');
      importGrades(classObj, 'cpf;Requirements;Design;Tests\n123.456.789-00;8,5;0;10');
      expect(gradeOf(classObj, ROBERTO_CPF, 'Requirements')).toBe(8.5);
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBe(0);
      expect(gradeOf(classObj, ROBERTO_CPF, 'Tests')).toBe(10);
    });

    it.each(['abc', '8a', '-1', '10.1', '10,5', '11', 'MAA'])('refuses the grade "%s" and records nothing', grade => {
      const classObj = newClass('simple');
      const message = refusal(classObj, `cpf;Design;Tests\n123.456.789-00;8;${grade}`);
      expect(message).toContain(`Tests has an invalid grade "${grade}" (it must be a number from 0 to 10)`);
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBeUndefined();
    });

    it('refuses a concept, which this class does not take', () => {
      const classObj = newClass('simple');
      expect(refusal(classObj, 'cpf,Design\n123.456.789-00,MA')).toContain('does not match the average calculation model');
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBeUndefined();
    });
  });

  describe('refusals', () => {
    it.each(['', '\n', 'cpf,Design', '\uFEFFcpf;Design\n'])('refuses the empty spreadsheet %j', csv => {
      expect(refusal(newClass(), csv)).toBe('The spreadsheet is empty');
    });

    it('refuses a spreadsheet without the cpf column', () => {
      expect(refusal(newClass(), 'Design\nMA')).toContain('"cpf" is required');
    });

    it('refuses a spreadsheet without goal columns', () => {
      expect(refusal(newClass(), 'cpf\n12345678900')).toContain('at least one goal column');
    });

    it('refuses a column that is not a goal', () => {
      expect(refusal(newClass(), 'cpf,Física\n12345678900,MA')).toContain('The goal "Física" does not exist');
    });

    it('refuses a goal that appears in two columns', () => {
      expect(refusal(newClass(), 'cpf,Design,design\n12345678900,MA,MPA')).toContain('"Design" appears more than once');
    });

    it('refuses a CPF that is not enrolled in the class and records nothing', () => {
      const classObj = newClass();
      const message = refusal(classObj, 'cpf,Design\n123.456.789-00,MA\n390.533.447-05,MPA');
      expect(message).toContain('line 3: CPF 390.533.447-05 was not found in the class');
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBeUndefined();
    });

    it('refuses a malformed CPF', () => {
      expect(refusal(newClass(), 'cpf,Design\n123,MA')).toContain('invalid CPF "123"');
    });

    it('refuses the same student twice', () => {
      const classObj = newClass();
      const message = refusal(classObj, 'cpf,Design\n123.456.789-00,MA\n12345678900,MPA');
      expect(message).toContain('line 3: CPF 123.456.789-00 appears more than once');
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBeUndefined();
    });

    it.each(['XYZ', 'MAA', 'M', 'ma a', 'MB'])('refuses the concept "%s" and records nothing', grade => {
      const classObj = newClass();
      const message = refusal(classObj, `cpf;Design;Tests\n123.456.789-00;MA;${grade}`);
      expect(message).toContain(`Tests has an invalid grade "${grade}" (it must be MA, MPA or MANA)`);
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBeUndefined();
    });

    it.each(['8', '7,5', '10', '0'])('refuses the number "%s" in a class that grades with concepts', grade => {
      const classObj = newClass();
      const message = refusal(classObj, `cpf;Design;Tests\n123.456.789-00;MA;${grade}`);
      expect(message).toContain('line 2: Tests: The grade does not match the average calculation model of the class');
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBeUndefined();
    });

    it('refuses any grade in a class with no model defined', () => {
      const classObj = newClass('none');
      expect(refusal(classObj, 'cpf,Design\n123.456.789-00,MA')).toContain('model of the class must be defined');
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBeUndefined();
    });

    it('refuses a row with a different number of columns', () => {
      expect(refusal(newClass(), 'cpf,Design,Tests\n12345678900,MA')).toContain('expected 3 columns but found 2');
    });

    it('refuses a spreadsheet where every grade cell is empty', () => {
      expect(refusal(newClass(), 'cpf,Design\n12345678900,')).toBe('The spreadsheet has no grades to import');
    });

    it('names the first problems and counts the rest', () => {
      const rows = Array.from({ length: 8 }, () => '12345678900,XYZ');
      const message = refusal(newClass(), `cpf,Design\n${rows.join('\n')}`);
      expect(message).toContain('(and 3 more)');
    });
  });
});
