import assert from 'assert/strict';
import { AverageCalculationSpecification, DEFAULT_AVERAGE_CALCULATION_SPECIFICATION } from '../../server/src/models/AverageCalculationSpecification';
import { EVALUATION_GOALS } from '../src/types/Evaluation';
import { AverageCalculationModel } from '../src/types/AverageCalculationSpecification';

const goals = [...EVALUATION_GOALS];
export const modelPattern = /^a turma está configurada com o tipo de média "([^"]+)"$/;
export const thresholdsPattern = /^o limiar de aprovação é "([^"]+)" e o limiar para a final é "([^"]+)"$/;
export const weightsPattern = /^os pesos são (.+) nas metas (.+?)\s*,?\s*respectivamente$/;
export const rowPattern = /^na linha da aluna "([^"]+)" vejo (as notas|os conceitos) (.+) nas metas (.+?)\s*,?\s*respectivamente e média "([^"]+)"$/;

// Names used by the feature, mapped to the values of the site's model selector.
export const MODELS: Record<string, AverageCalculationModel> = {
  'Numeric without weights': 'simple',
  'Numeric with weights': 'weighted',
  Concepts: 'concepts',
  'média simples': 'simple'
};

export const quotedValues = (text: string): string[] =>
  Array.from(text.matchAll(/"([^"]+)"/g), match => match[1]);

// Prepare only Context steps. Expected averages and colors are never seeded:
// the application must calculate them after loading the temporary file.
export function initialData(steps: readonly { text: string; type?: string }[]) {
  const context = steps.filter(step => step.type === 'Context').map(step => step.text);
  const match = (pattern: RegExp) => context.map(text => text.match(pattern)).find(result => result !== null);
  const modelMatch = match(modelPattern) ?? match(/^a opção "([^"]+)" está selecionada$/);
  const thresholdsMatch = match(thresholdsPattern);
  const weightsMatch = match(weightsPattern);
  const rowMatch = match(rowPattern);
  let specification = DEFAULT_AVERAGE_CALCULATION_SPECIFICATION;
  let model: AverageCalculationModel | undefined;

  if (modelMatch) {
    assert.ok(Object.prototype.hasOwnProperty.call(MODELS, modelMatch[1]), `Unknown model: ${modelMatch[1]}`);
    model = MODELS[modelMatch[1]];
    const weights = weightsMatch ? quotedValues(weightsMatch[1]) : ['1', '1', '1', '1', '1', '5'];
    if (weightsMatch) {
      assert.equal(weights.length, goals.length);
      assert.deepEqual(quotedValues(weightsMatch[2]), goals);
    }
    specification = AverageCalculationSpecification.forModel(model, {
      minimumAverageToPass: Number(thresholdsMatch?.[1] ?? 7),
      minimumAverageForFinalExam: Number(thresholdsMatch?.[2] ?? 3),
      ...(model === 'weighted' && {
        goalWeights: Object.fromEntries(goals.map((goal, index) => [goal, Number(weights[index])]))
      })
    });
  }

  const evaluations: { goal: string; grade: string | number }[] = [];
  if (rowMatch) {
    assert.equal(rowMatch[1], 'Marina');
    assert.equal(rowMatch[2], model === 'concepts' ? 'os conceitos' : 'as notas');
    const grades = quotedValues(rowMatch[3]);
    assert.equal(grades.length, goals.length);
    assert.deepEqual(quotedValues(rowMatch[4]), goals);
    grades.forEach((grade, index) => {
      if (grade !== '-') evaluations.push({ goal: goals[index], grade: model === 'concepts' ? grade : Number(grade) });
    });
  }

  return {
    students: [{ name: 'Marina', cpf: '12345678901', email: 'marina@example.com' }],
    classes: [{
      topic: 'ESS', year: 2026, semester: 1,
      averageCalculationSpecification: specification.toJSON(),
      enrollments: [{ studentCPF: '12345678901', evaluations }]
    }]
  };
}
