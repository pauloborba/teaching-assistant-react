import { Question } from './Question';

// Representa uma prova cadastrada
export interface Exam {
    code: string;
    name: string;
    questionCodes: string[];
}

// Dados que enviamos para criar uma prova
export interface CreateExamRequest {
    name: string;
    questionCodes: string[];
}

// Dados completos retornados pela consulta de uma prova
export interface ExamDetail extends Exam {
    questions: Question[];
    subjects: string[];
}


// Dados informados pelo professor para gerar os PDFs de uma prova cadastrada
export interface GenerateExamPdfsRequest {
    evaluationType: string;
    evaluationDate: string;
    studentCount: number;
}

// Arquivo compactado produzido pelo servidor
export interface GeneratedPdfPackage {
    blob: Blob;
    fileName: string;
    // Presente quando o arquivo foi gerado com ressalva (ex.: provas repetidas)
    warning?: string;
}
