import { DomainError } from './DomainError';

/** A non-blank record of a CSV text, with the line where it starts. */
export interface CsvRecord {
  line: number;
  fields: string[];
}

/**
 * Tells which delimiter a CSV text uses, by looking at its first line: ';'
 * when it has more semicolons than commas, ',' otherwise. Excel in
 * Portuguese exports ';', because ',' is its decimal separator.
 */
export function detectDelimiter(text: string): ',' | ';' {
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;
  for (const char of text) {
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (char === '\n' || char === '\r') {
        break;
      }
      if (char === ',') {
        commas++;
      } else if (char === ';') {
        semicolons++;
      }
    }
  }
  return semicolons > commas ? ';' : ',';
}

/**
 * Reads a CSV text into records of trimmed fields. Handles a UTF-8 byte
 * order mark, quoted fields (with "" for a quote, and delimiters or line
 * breaks inside the quotes) and any of \n, \r\n and \r as line break.
 * Blank lines, and lines where every field is empty, are skipped.
 * @throws DomainError when a quoted field is never closed
 */
export function parseCsv(text: string): CsvRecord[] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const delimiter = detectDelimiter(source);
  const records: CsvRecord[] = [];
  let fields: string[] = [];
  let field = '';
  let inQuotes = false;
  let line = 1;
  let recordLine = 1;

  const endField = (): void => {
    fields.push(field.trim());
    field = '';
  };
  const endRecord = (): void => {
    endField();
    if (fields.some(value => value !== '')) {
      records.push({ line: recordLine, fields });
    }
    fields = [];
  };

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === '\n') {
          line++;
        }
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      endField();
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') {
        i++;
      }
      endRecord();
      line++;
      recordLine = line;
    } else {
      field += char;
    }
  }

  if (inQuotes) {
    throw new DomainError('The spreadsheet has a quoted field that is never closed');
  }
  if (field !== '' || fields.length > 0) {
    endRecord();
  }
  return records;
}
