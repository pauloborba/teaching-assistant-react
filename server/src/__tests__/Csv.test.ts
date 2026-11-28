import { detectDelimiter, parseCsv } from '../models/Csv';
import { DomainError } from '../models/DomainError';

const fieldsOf = (text: string) => parseCsv(text).map(record => record.fields);

describe('detectDelimiter', () => {
  it('uses the comma by default', () => {
    expect(detectDelimiter('cpf,Design')).toBe(',');
    expect(detectDelimiter('cpf')).toBe(',');
  });

  it('uses the semicolon when the header has more semicolons than commas', () => {
    expect(detectDelimiter('cpf;Design;Tests')).toBe(';');
  });

  it('ignores delimiters inside quotes and after the first line', () => {
    expect(detectDelimiter('"a;b;c",d\n1;2;3')).toBe(',');
  });
});

describe('parseCsv', () => {
  it('reads comma and semicolon separated records', () => {
    expect(fieldsOf('cpf,Design\n123,8')).toEqual([['cpf', 'Design'], ['123', '8']]);
    expect(fieldsOf('cpf;Design\n123;7,5')).toEqual([['cpf', 'Design'], ['123', '7,5']]);
  });

  it('accepts a decimal comma inside quotes in a comma separated file', () => {
    expect(fieldsOf('cpf,Design\n123,"7,5"')[1]).toEqual(['123', '7,5']);
  });

  it('handles the three kinds of line break', () => {
    expect(fieldsOf('a,b\r\n1,2\r3,4\n5,6')).toHaveLength(4);
  });

  it('skips the byte order mark, blank lines and rows of empty fields', () => {
    expect(fieldsOf('\uFEFFcpf;Design\n\n123;8\n;\n')).toEqual([['cpf', 'Design'], ['123', '8']]);
  });

  it('trims the fields', () => {
    expect(fieldsOf(' cpf , Design \n 123 , 8 ')).toEqual([['cpf', 'Design'], ['123', '8']]);
  });

  it('keeps empty fields so that columns stay aligned', () => {
    expect(fieldsOf('cpf,Design,Tests\n123,,9')[1]).toEqual(['123', '', '9']);
  });

  it('reads escaped quotes and line breaks inside quotes', () => {
    expect(fieldsOf('a,b\n"he said ""hi""","x\ny"')[1]).toEqual(['he said "hi"', 'x\ny']);
  });

  it('numbers the records by the line where they start', () => {
    const records = parseCsv('a,b\n\n1,"x\ny"\n3,4');
    expect(records.map(record => record.line)).toEqual([1, 3, 5]);
  });

  it('returns no records for an empty text', () => {
    expect(parseCsv('')).toEqual([]);
    expect(parseCsv('\n\n')).toEqual([]);
  });

  it('refuses a quoted field that is never closed', () => {
    expect(() => parseCsv('a,b\n1,"2')).toThrow(DomainError);
  });
});
