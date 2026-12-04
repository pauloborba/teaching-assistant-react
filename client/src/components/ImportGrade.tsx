import React, { useEffect, useRef, useState } from 'react';
import { gradeImportService } from '../services/GradeImportService';

interface ImportGradeComponentProps {
  classID: string;
  /** Called after a successful import, so that the page can show the new grades. */
  onImported?: () => void | Promise<void>;
}

/**
 * Fills the grades of a class from a .csv spreadsheet. The server is the only
 * judge of the file (type, size, content), and its message is shown as is.
 */
export const ImportGradeComponent: React.FC<ImportGradeComponentProps> = (
  { classID = '', onImported }
) => {
  const [file, setFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // A result belongs to the class it was obtained for
  useEffect(() => {
    setFeedback(null);
  }, [classID]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !classID) {
      return;
    }
    setIsImporting(true);
    setFeedback(null);
    try {
      const result = await gradeImportService.importGrades(classID, file);
      setFeedback({
        kind: 'success',
        text: `Import completed: ${result.gradesImported} grade(s) for ${result.studentsUpdated} student(s).`
      });
      setFile(null);
      if (fileInput.current) {
        fileInput.current.value = '';
      }
      await onImported?.();
    } catch (error) {
      setFeedback({ kind: 'error', text: (error as Error).message });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <form className="import-grade" onSubmit={handleSubmit} data-testid="grade-import">
      <h4>Import grades from a spreadsheet</h4>
      <p className="import-grade-help">
        A .csv file whose first line names the columns: cpf and one column per goal
        (for example Requirements and Design). Each cell holds a grade: MA, MPA or MANA
        (or a number from 0 to 10, in a class with a numeric model). An empty cell keeps the current grade.
      </p>
      <div className="import-grade-controls">
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          aria-label="Spreadsheet (.csv)"
          data-testid="grade-import-file"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setFeedback(null);
          }}
        />
        <button
          type="submit"
          disabled={!file || !classID || isImporting}
          data-testid="grade-import-submit"
        >
          {isImporting ? 'Importing...' : 'Fill table'}
        </button>
      </div>
      {feedback && (
        <div
          className={feedback.kind === 'success' ? 'success-message' : 'error-message'}
          role={feedback.kind === 'success' ? 'status' : 'alert'}
          data-testid="grade-import-feedback"
        >
          {feedback.text}
        </div>
      )}
    </form>
  );
};
