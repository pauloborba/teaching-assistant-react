import { Student } from './Student';

/** A goal whose divergence is greater than the discrepancy threshold of the class. */
export interface DiscrepantGoal {
  goal: string;
  /** Number of levels between the self-assessment grade and the professor's grade of the goal */
  divergence: number;
}

/** A student whose discrepancy could be computed. */
export interface StudentDiscrepancy {
  student: Student;
  /** Number of discrepant goals */
  discrepancy: number;
  /** Whether at least one goal is discrepant */
  discrepant: boolean;
  /** The discrepant goals, in the order of the goals of the class */
  discrepantGoals: DiscrepantGoal[];
}

/** A student whose discrepancy could not be computed, and the grades that are missing. */
export interface UncomputableStudent {
  student: Student;
  missing: string;
}

/** What the server tells about the discrepancies of a class (same shape as the server's). */
export interface DiscrepancyReport {
  discrepancyThreshold: number;
  /** The students whose discrepancy could be computed, the greatest discrepancy first */
  students: StudentDiscrepancy[];
  uncomputable: UncomputableStudent[];
  discrepantCount: number;
  computableCount: number;
  /** Whole percentage of the computable students that are discrepant */
  discrepantPercentage: number;
}
