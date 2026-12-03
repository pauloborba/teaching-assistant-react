import { Class } from '../models/Class';
import { Student } from '../models/Student';
import { AverageCalculationSpecification } from '../models/AverageCalculationSpecification';
import { DomainError } from '../models/DomainError';
import { importGrades, parseGrade } from '../models/GradeImport';

const ROBERTO_CPF = '12345678900';
const CARLOS_CPF = '11144477735';

function newClass(model: 'simple' | 'concepts' = 'simple'): Class {
  const specification = model === 'simple'
    ? AverageCalculationSpecification.forModel('simple', { minimumAverageToPass: 7, minimumAverageForFinalExam: 3 })
    : AverageCalculationSpecification.forModel('concepts');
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
  it.each([['0', 0], ['10', 10], ['8.5', 8.5], ['7,5', 7.5], ['09', 9]])('reads "%s"', (text, expected) => {
    expect(parseGrade(text)).toBe(expected);
  });

  it.each(['', 'abc', '8a', '-1', '10.1', '10,5', '11', '1e1', 'Infinity', '7,', ',5', '1.2.3'])('refuses "%s"', text => {
    expect(parseGrade(text)).toBeNull();
  });
});

describe('importGrades', () => {
  it('fills one grade per goal column of each student', () => {
    const classObj = newClass();
    const result = importGrades(classObj,
      'cpf,Requirements,Design\n123.456.789-00,8.5,9\n111.444.777-35,"7,5",6');

    expect(result).toEqual({ gradesImported: 4, studentsUpdated: 2 });
    expect(gradeOf(classObj, ROBERTO_CPF, 'Requirements')).toBe(8.5);
    expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBe(9);
    expect(gradeOf(classObj, CARLOS_CPF, 'Requirements')).toBe(7.5);
    expect(gradeOf(classObj, CARLOS_CPF, 'Design')).toBe(6);
  });

  it('reads a semicolon separated spreadsheet with decimal commas', () => {
    const classObj = newClass();
    importGrades(classObj, 'cpf;Tests\n123.456.789-00;7,5');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Tests')).toBe(7.5);
  });

  it('accepts a CPF without punctuation', () => {
    const classObj = newClass();
    importGrades(classObj, 'cpf,Design\n12345678900,9');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBe(9);
  });

  it('accepts the columns in any order, in any case, and ignores a name column', () => {
    const classObj = newClass();
    importGrades(classObj, 'Nome,DESIGN,CPF\nRoberto,9,123.456.789-00');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBe(9);
  });

  it('replaces the grades the student already has', () => {
    const classObj = newClass();
    classObj.findEnrollmentByStudentCPF(ROBERTO_CPF)!.addOrUpdateEvaluation('Requirements', 5);
    importGrades(classObj, 'cpf,Requirements\n123.456.789-00,8');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Requirements')).toBe(8);
  });

  it('keeps the grades of goals without a column and of empty cells', () => {
    const classObj = newClass();
    const roberto = classObj.findEnrollmentByStudentCPF(ROBERTO_CPF)!;
    roberto.addOrUpdateEvaluation('Design', 6);
    roberto.addOrUpdateEvaluation('Tests', 7);
    const result = importGrades(classObj, 'cpf,Requirements,Tests\n123.456.789-00,8,');

    expect(result.gradesImported).toBe(1);
    expect(gradeOf(classObj, ROBERTO_CPF, 'Requirements')).toBe(8);
    expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBe(6);
    expect(gradeOf(classObj, ROBERTO_CPF, 'Tests')).toBe(7);
  });

  it('accepts the limits 0 and 10', () => {
    const classObj = newClass();
    importGrades(classObj, 'cpf,Design,Tests\n123.456.789-00,0,10');
    expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBe(0);
    expect(gradeOf(classObj, ROBERTO_CPF, 'Tests')).toBe(10);
  });

  describe('refusals', () => {
    it.each(['', '\n', 'cpf,Design', '\uFEFFcpf;Design\n'])('refuses the empty spreadsheet %j', csv => {
      expect(refusal(newClass(), csv)).toBe('The spreadsheet is empty');
    });

    it('refuses a spreadsheet without the cpf column', () => {
      expect(refusal(newClass(), 'Design\n8')).toContain('"cpf" is required');
    });

    it('refuses a spreadsheet without goal columns', () => {
      expect(refusal(newClass(), 'cpf\n12345678900')).toContain('at least one goal column');
    });

    it('refuses a column that is not a goal', () => {
      expect(refusal(newClass(), 'cpf,Física\n12345678900,8')).toContain('The goal "Física" does not exist');
    });

    it('refuses a goal that appears in two columns', () => {
      expect(refusal(newClass(), 'cpf,Design,design\n12345678900,8,9')).toContain('"Design" appears more than once');
    });

    it('refuses a CPF that is not enrolled in the class and records nothing', () => {
      const classObj = newClass();
      const message = refusal(classObj, 'cpf,Design\n123.456.789-00,8\n390.533.447-05,9');
      expect(message).toContain('line 3: CPF 390.533.447-05 was not found in the class');
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBeUndefined();
    });

    it('refuses a malformed CPF', () => {
      expect(refusal(newClass(), 'cpf,Design\n123,8')).toContain('invalid CPF "123"');
    });

    it('refuses the same student twice', () => {
      const classObj = newClass();
      const message = refusal(classObj, 'cpf,Design\n123.456.789-00,8\n12345678900,9');
      expect(message).toContain('line 3: CPF 123.456.789-00 appears more than once');
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBeUndefined();
    });

    it.each(['abc', '8a', '-1', '10.1', '10,5', '11'])('refuses the grade "%s" and records nothing', grade => {
      const classObj = newClass();
      const csv = `cpf;Design;Tests\n123.456.789-00;8;${grade}`;
      expect(refusal(classObj, csv)).toContain(`Tests has an invalid grade "${grade}"`);
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBeUndefined();
    });

    it('refuses a row with a different number of columns', () => {
      expect(refusal(newClass(), 'cpf,Design,Tests\n12345678900,8')).toContain('expected 3 columns but found 2');
    });

    it('refuses a spreadsheet where every grade cell is empty', () => {
      expect(refusal(newClass(), 'cpf,Design\n12345678900,')).toBe('The spreadsheet has no grades to import');
    });

    it('names the first problems and counts the rest', () => {
      const rows = Array.from({ length: 8 }, () => '12345678900,abc');
      const message = refusal(newClass(), `cpf,Design\n${rows.join('\n')}`);
      expect(message).toContain('(and 3 more)');
    });

    it('refuses numeric grades in a class that does not take them', () => {
      const classObj = newClass('concepts');
      expect(() => importGrades(classObj, 'cpf,Design\n123.456.789-00,8')).toThrow(DomainError);
      expect(gradeOf(classObj, ROBERTO_CPF, 'Design')).toBeUndefined();
    });
  });
});
