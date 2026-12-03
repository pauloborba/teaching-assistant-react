import express, { Request, Response } from 'express';
import cors from 'cors';
import { StudentSet } from './models/StudentSet';
import { Student } from './models/Student';
import { Evaluation } from './models/Evaluation';
import { Classes } from './models/Classes';
import { Class } from './models/Class';
import { Report } from './models/Report';
import { RoteiroService } from './services/RoteiroService';
import { QuestaoService } from './services/QuestaoService';
import { Roteiro } from './models/Roteiro';
import { RoteiroList } from './models/RoteiroList';
import { Questao } from './models/Questao';
import { QuestaoList } from './models/QuestaoList';
import { ResponseTimeReport, StudentResponseData } from './models/ResponseTimeReport';
import { ComparacaoService } from './models/ComparacaoService';
import * as fs from 'fs';
import * as path from 'path';
import { EspecificacaoDoCalculoDaMedia, DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA } from './models/EspecificacaoDoCalculoDaMedia';
import { RoteiroAluno } from './models/RoteiroAluno';
import { RoteiroAlunoList } from './models/RoteiroAlunoList';
import { RespostaQuestao } from './models/RespostaQuestao';
import {
  RoteiroAlunoService,
  MENSAGEM_ROTEIRO_NAO_ENCONTRADO,
  MENSAGEM_ALUNO_FORA_DA_TURMA,
  MENSAGEM_QUESTAO_NAO_ENCONTRADA,
  MENSAGEM_PRAZO_ENCERRADO
} from './models/RoteiroAlunoService';
import { MENSAGEM_IMAGEM_INVALIDA } from './models/RoteiroAluno';

import { Monitor, MonitorList, StatusMonitor } from './models/Monitor';
import { Alocacao, AlocacaoList } from './models/Alocacao';
import { AlocacaoService } from './services/AlocacaoService';
import { createAlocacaoRouter } from './routes/alocacaoRoutes';

// usado para ler arquivos em POST
const multer = require('multer');

// pasta usada para salvar os upload's feitos
const upload_dir = multer({ dest: 'tmp_data/' });

const app = express();
const PORT = 3005;

// Middleware
app.use(cors());
app.use(express.json());

// Imagens enviadas como resposta aos roteiros (ex.: /uploads/respostas/r2/77777777777/q5-1764280000000.png)
const UPLOADS_DIR = path.resolve('./uploads');
app.use('/uploads', express.static(UPLOADS_DIR));

// Helper function to clean CPF
const cleanCPF = (cpf: string): string => {
  return cpf.replace(/[.-]/g, '');
};

// In-memory storage with file persistence
const studentSet = new StudentSet();
const classes = new Classes();
const monitorList = new MonitorList();
const alocacaoList = new AlocacaoList();
const alocacaoService = new AlocacaoService(monitorList, alocacaoList);

const questaoList = new QuestaoList();
const roteiroAlunoList = new RoteiroAlunoList();
const roteiroService = new RoteiroService(new RoteiroList(), questaoList, {
  turmaExiste: (turmaId) => classes.findClassById(turmaId) !== undefined,
  possuiRespostas: (roteiroId) => roteiroAlunoList.getAll().some(ra => ra.getRoteiroId() === roteiroId)
});
const roteiroList = roteiroService.getRoteiroList();
const questaoService = new QuestaoService(questaoList, roteiroList);
const roteiroAlunoService = new RoteiroAlunoService(roteiroList, roteiroAlunoList, classes, questaoList);
const comparacaoService = new ComparacaoService(classes, roteiroList, roteiroAlunoList);

const dataFile = path.resolve('./data/app-data.json');

// Persistence functions
const ensureDataDirectory = (): void => {
  const dataDir = path.dirname(dataFile);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
};

const saveDataToFile = (): void => {
  try {
    const data = {
      students: studentSet.getAllStudents().map(student => ({
        name: student.name,
        cpf: student.getCPF(),
        email: student.email
      })),
      classes: classes.getAllClasses().map(classObj => ({
        topic: classObj.getTopic(),
        semester: classObj.getSemester(),
        year: classObj.getYear(),
        especificacaoDoCalculoDaMedia: classObj.getEspecificacaoDoCalculoDaMedia().toJSON(),
        enrollments: classObj.getEnrollments().map(enrollment => ({
          studentCPF: enrollment.getStudent().getCPF(),
          evaluations: enrollment.getEvaluations().map(evaluation => evaluation.toJSON())
        }))
      })),
      questoes: questaoList.getAll().map(questao => questao.toJSON()),
      roteiros: roteiroList.getAll().map(roteiro => roteiro.toJSON()),
      roteirosAlunos: roteiroAlunoList.getAll().map(roteiroAluno => roteiroAluno.toJSON()),
      monitors: monitorList.getAll().map(m => m.toJSON()),
      alocacoes: alocacaoList.getAll().map(a => a.toJSON())
    };

    ensureDataDirectory();
    fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), 'utf8');
  } catch (error) {
    console.error('Error saving data to file:', error);
  }
};

// Load data from file
const loadDataFromFile = (): void => {
  try {
    if (fs.existsSync(dataFile)) {
      const fileContent = fs.readFileSync(dataFile, 'utf-8');
      const data = JSON.parse(fileContent);

      // Load students
      if (data.students && Array.isArray(data.students)) {
        data.students.forEach((studentData: any) => {
          const student = new Student(
            studentData.name,
            studentData.cpf,
            studentData.email
          );

          try {
            studentSet.addStudent(student);
          } catch (error) {
            console.error(`Error adding student ${studentData.name}:`, error);
          }
        });
      }

      // Load classes with enrollments
      if (data.classes && Array.isArray(data.classes)) {
        data.classes.forEach((classData: any) => {
          try {
            const classObj = new Class(classData.topic, classData.semester, classData.year, EspecificacaoDoCalculoDaMedia.fromJSON(classData.especificacaoDoCalculoDaMedia));
            classes.addClass(classObj);

            // Load enrollments for this class
            if (classData.enrollments && Array.isArray(classData.enrollments)) {
              classData.enrollments.forEach((enrollmentData: any) => {
                const student = studentSet.findStudentByCPF(cleanCPF(enrollmentData.studentCPF));
                if (student) {
                  const enrollment = classObj.addEnrollment(student);

                  // Load evaluations for this enrollment
                  if (enrollmentData.evaluations && Array.isArray(enrollmentData.evaluations)) {
                    enrollmentData.evaluations.forEach((evalData: any) => {
                      const evaluation = Evaluation.fromJSON(evalData);
                      enrollment.addOrUpdateEvaluation(evaluation.getGoal(), evaluation.getGrade());
                    });
                  }

                  // Load medias and attendance status if provided in the data file
                  if (typeof enrollmentData.mediaPreFinal !== 'undefined') {
                    enrollment.setMediaPreFinal(enrollmentData.mediaPreFinal);
                  }
                  if (typeof enrollmentData.mediaPosFinal !== 'undefined') {
                    enrollment.setMediaPosFinal(enrollmentData.mediaPosFinal);
                  }
                  if (typeof enrollmentData.reprovadoPorFalta !== 'undefined') {
                    enrollment.setReprovadoPorFalta(Boolean(enrollmentData.reprovadoPorFalta));
                  }
                } else {
                  console.error(`Student with CPF ${enrollmentData.studentCPF} not found for enrollment`);
                }
              });
            }
          } catch (error) {
            console.error(`Error adding class ${classData.topic}:`, error);
          }
        });
      }

      // Load question bank (before roteiros, which reference questions by id)
      if (data.questoes && Array.isArray(data.questoes)) {
        data.questoes.forEach((questaoData: any) => {
          try {
            questaoList.add(Questao.fromJSON(questaoData));
          } catch (error) {
            console.error(`Error loading question ${questaoData?.id}:`, error);
          }
        });
      }

      // Load roteiros
      if (data.roteiros && Array.isArray(data.roteiros)) {
        data.roteiros.forEach((roteiroData: any) => {
          try {
            roteiroList.add(Roteiro.fromJSON(roteiroData));
          } catch (error) {
            console.error(`Error adding roteiro ${roteiroData.id}:`, error);
          }
        });
      }

      // Load students' progress in roteiros
      if (data.roteirosAlunos && Array.isArray(data.roteirosAlunos)) {
        data.roteirosAlunos.forEach((roteiroAlunoData: any) => {
          try {
            roteiroAlunoList.add(RoteiroAluno.fromJSON(roteiroAlunoData));
          } catch (error) {
            console.error(`Error adding progress of ${roteiroAlunoData.cpfAluno} in ${roteiroAlunoData.roteiroId}:`, error);
          }
        });
      }

      // Load monitors
      if (data.monitors && Array.isArray(data.monitors)) {
        data.monitors.forEach((m: any) => {
          try {
            monitorList.add(new Monitor(m.id, m.name, m.email, m.status || StatusMonitor.DISPONIVEL));
          } catch (error) {
            console.error(`Error adding monitor ${m.name}:`, error);
          }
        });
      }

      // Load alocacoes
      if (data.alocacoes && Array.isArray(data.alocacoes)) {
        data.alocacoes.forEach((a: any) => {
          try {
            const rawCPF = a.aluno?.cpf || a.alunoCPF;
            const student = rawCPF ? studentSet.findStudentByCPF(cleanCPF(rawCPF)) : undefined;
            const monitor = monitorList.findById(a.monitor?.id || a.monitorId);
            const classObj = a.classId ? classes.findClassById(a.classId) : undefined;

            if (student && monitor && classObj) {
              alocacaoList.add(new Alocacao(a.classId, student, monitor));
            } else {
              console.warn('Skipping alocacao during load due to missing reference:', {
                classId: a.classId,
                cpf: rawCPF,
                monitorId: a.monitor?.id || a.monitorId,
                hasStudent: Boolean(student),
                hasMonitor: Boolean(monitor),
                hasClass: Boolean(classObj)
              });
            }
          } catch (error) {
            console.error('Error loading alocacao from file:', error);
          }
        });
      }
    }
  } catch (error) {
    console.error('Error loading data from file:', error);
  }
};

// Test mode flag to disable file persistence
const isTestMode = process.env.NODE_ENV === 'test';

// Pausada pelos testes de aceitação, para não alterarem o arquivo de dados (ver /api/teste/iniciar)
let persistenciaPausada = false;

// Trigger save after any modification (async to not block operations)
const triggerSave = (): void => {
  if (!isTestMode && !persistenciaPausada) {
    setImmediate(() => {
      if (!persistenciaPausada) {
        saveDataToFile();
      }
    });
  }
};

// Load existing data on startup (only in non-test mode)
if (!isTestMode) {
  loadDataFromFile();

  // STUB: seed inicial de monitores pré-cadastrados
  if (monitorList.getAll().length === 0) {
    monitorList.add(new Monitor('m1', 'Lucas Silva', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    monitorList.add(new Monitor('m2', 'Maria Oliveira', 'maria@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    monitorList.add(new Monitor('m3', 'Pedro Santos', 'pedro@cin.ufpe.br', StatusMonitor.INDISPONIVEL));
    triggerSave();
  }
}

// Routes

// GET /api/students - Get all students
app.get('/api/students', (req: Request, res: Response) => {
  try {
    const students = studentSet.getAllStudents();
    res.json(students.map(s => s.toJSON()));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch students' });
  }
});

// POST /api/students - Add a new student
app.post('/api/students', (req: Request, res: Response) => {
  try {
    const { name, cpf, email } = req.body;

    if (!name || !cpf || !email) {
      return res.status(400).json({ error: 'Name, CPF, and email are required' });
    }

    const student = new Student(name, cpf, email);
    const addedStudent = studentSet.addStudent(student);
    triggerSave();
    res.status(201).json(addedStudent.toJSON());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// PUT /api/students/:cpf - Update a student
app.put('/api/students/:cpf', (req: Request, res: Response) => {
  try {
    const { cpf } = req.params;
    const { name, email } = req.body;

    if (!name || !email) {
      return res.status(400).json({ error: 'Name and email are required for update' });
    }

    const updatedStudent = new Student(name, cpf, email);
    const result = studentSet.updateStudent(updatedStudent);
    triggerSave();
    res.json(result.toJSON());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// DELETE /api/students/:cpf - Delete a student
app.delete('/api/students/:cpf', (req: Request, res: Response) => {
  try {
    const { cpf } = req.params;
    const cleanedCPF = cleanCPF(cpf);
    const success = studentSet.removeStudent(cleanedCPF);

    if (!success) {
      return res.status(404).json({ error: 'Student not found' });
    }

    triggerSave();
    res.status(204).send();
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// GET /api/students/:cpf - Get a specific student
app.get('/api/students/:cpf', (req: Request, res: Response) => {
  try {
    const { cpf } = req.params;
    const cleanedCPF = cleanCPF(cpf);
    const student = studentSet.findStudentByCPF(cleanedCPF);

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    res.json(student.toJSON());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// POST /api/students/login - Identifica o aluno pelo CPF e email (área do aluno)
app.post('/api/students/login', (req: Request, res: Response) => {
  try {
    const { cpf, email } = req.body;

    if (!cpf || !email) {
      return res.status(400).json({ error: 'CPF e email são obrigatórios' });
    }

    const student = studentSet.findStudentByCPF(cleanCPF(String(cpf)));
    const emailInformado = String(email).trim().toLowerCase();

    if (!student || student.email.toLowerCase() !== emailInformado) {
      return res.status(401).json({ error: 'CPF ou email não conferem' });
    }

    res.json(student.toJSON());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

const MENSAGEM_ALUNO_NAO_ENCONTRADO = 'Student not found';

// CPF (sem pontuação) do aluno informado na rota. Se o aluno não existe, já responde 404 e devolve undefined.
const cpfDoAlunoDaRota = (req: Request, res: Response): string | undefined => {
  const cpf = cleanCPF(req.params.cpf);
  if (!studentSet.findStudentByCPF(cpf)) {
    res.status(404).json({ error: MENSAGEM_ALUNO_NAO_ENCONTRADO });
    return undefined;
  }
  return cpf;
};

// GET /api/students/:cpf/roteiros - Roteiros das turmas do aluno, com a situação de cada um
app.get('/api/students/:cpf/roteiros', (req: Request, res: Response) => {
  try {
    const cleanedCPF = cpfDoAlunoDaRota(req, res);
    if (!cleanedCPF) return;

    const { roteiros, houveAlteracao } = roteiroAlunoService.listarRoteirosDoAluno(cleanedCPF, new Date());
    if (houveAlteracao) {
      triggerSave();
    }
    res.json(roteiros);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// Resposta de erro das rotas de responder roteiros:
// - grava o envio automático feito no prazo, mesmo quando a operação foi recusada;
// - marca prazoEncerrado para o front levar o aluno de volta a "Meus Roteiros".
const responderErroDoRoteiroDoAluno = (res: Response, error: unknown): void => {
  const err = error as Error & { houveAlteracao?: boolean };
  if (err.houveAlteracao) {
    triggerSave();
  }
  const status =
    err.message === MENSAGEM_ROTEIRO_NAO_ENCONTRADO || err.message === MENSAGEM_QUESTAO_NAO_ENCONTRADA ? 404 :
    err.message === MENSAGEM_ALUNO_FORA_DA_TURMA ? 403 : 400;
  res.status(status).json(
    err.message === MENSAGEM_PRAZO_ENCERRADO ? { error: err.message, prazoEncerrado: true } : { error: err.message }
  );
};

// POST /api/students/:cpf/roteiros/:id/abrir - Abre o roteiro para responder ou retoma de onde parou
app.post('/api/students/:cpf/roteiros/:id/abrir', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const cleanedCPF = cpfDoAlunoDaRota(req, res);
    if (!cleanedCPF) return;

    const { dados, houveAlteracao } = roteiroAlunoService.abrirOuRetomar(id, cleanedCPF, new Date());
    if (houveAlteracao) {
      triggerSave();
    }
    res.json(dados);
  } catch (error) {
    responderErroDoRoteiroDoAluno(res, error);
  }
});

// PUT /api/students/:cpf/roteiros/:id/questoes/:questaoId - Grava a resposta e/ou o tempo em uma questão
// Corpo: { tempo: segundos gastos nesta passagem pela questão, valor?: resposta do aluno }
app.put('/api/students/:cpf/roteiros/:id/questoes/:questaoId', (req: Request, res: Response) => {
  try {
    const { id, questaoId } = req.params;
    const { tempo, valor } = req.body;
    const cleanedCPF = cpfDoAlunoDaRota(req, res);
    if (!cleanedCPF) return;

    const resultado = roteiroAlunoService.salvarQuestao(id, cleanedCPF, questaoId, Number(tempo), new Date(), valor);
    triggerSave();
    res.json(resultado);
  } catch (error) {
    responderErroDoRoteiroDoAluno(res, error);
  }
});

// POST /api/students/:cpf/roteiros/:id/enviar - Conclui o roteiro (todas as questões respondidas)
app.post('/api/students/:cpf/roteiros/:id/enviar', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const cleanedCPF = cpfDoAlunoDaRota(req, res);
    if (!cleanedCPF) return;

    const progresso = roteiroAlunoService.enviarRoteiro(id, cleanedCPF, new Date());
    triggerSave();
    res.json(progresso);
  } catch (error) {
    responderErroDoRoteiroDoAluno(res, error);
  }
});

// Upload da imagem de resposta: grava em uploads/respostas/<roteiro>/<cpf>/<questao>-<timestamp>.<ext>
const EXTENSAO_POR_TIPO: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp'
};
const TAMANHO_MAXIMO_IMAGEM = 5 * 1024 * 1024; // 5 MB
const segmentoSeguro = (texto: string): string => texto.replace(/[^A-Za-z0-9_-]/g, '_');

const uploadImagemResposta = multer({
  storage: multer.diskStorage({
    destination: (req: Request, _file: any, cb: (erro: Error | null, pasta: string) => void) => {
      const pasta = path.join(
        UPLOADS_DIR,
        'respostas',
        segmentoSeguro(req.params.id),
        segmentoSeguro(cleanCPF(req.params.cpf))
      );
      fs.mkdirSync(pasta, { recursive: true });
      cb(null, pasta);
    },
    filename: (req: Request, file: any, cb: (erro: Error | null, nome: string) => void) => {
      cb(null, `${segmentoSeguro(req.params.questaoId)}-${Date.now()}${EXTENSAO_POR_TIPO[file.mimetype]}`);
    }
  }),
  limits: { fileSize: TAMANHO_MAXIMO_IMAGEM },
  fileFilter: (_req: Request, file: any, cb: (erro: Error | null, aceitar: boolean) => void) => {
    cb(null, file.mimetype in EXTENSAO_POR_TIPO);
  }
});

// Remove o arquivo enviado quando a resposta não pôde ser gravada
const descartarArquivo = (arquivo?: { path: string }): void => {
  if (arquivo) {
    fs.unlink(arquivo.path, () => undefined);
  }
};

// POST /api/students/:cpf/roteiros/:id/questoes/:questaoId/imagem - Grava uma imagem como resposta
// Corpo multipart: imagem (arquivo) e tempo (segundos gastos nesta passagem pela questão)
app.post('/api/students/:cpf/roteiros/:id/questoes/:questaoId/imagem', (req: Request, res: Response) => {
  uploadImagemResposta.single('imagem')(req, res, (erroUpload: any) => {
    const arquivo = (req as any).file as { path: string } | undefined;
    try {
      if (erroUpload) {
        const message = erroUpload.code === 'LIMIT_FILE_SIZE' ? 'A imagem deve ter no máximo 5 MB.' : erroUpload.message;
        return res.status(400).json({ error: message });
      }
      if (!arquivo) {
        return res.status(400).json({ error: MENSAGEM_IMAGEM_INVALIDA });
      }

      const { id, questaoId } = req.params;
      const cleanedCPF = cpfDoAlunoDaRota(req, res);
      if (!cleanedCPF) {
        descartarArquivo(arquivo);
        return;
      }
      if (questaoList.findById(questaoId)?.getTipo() !== 'imagem') {
        descartarArquivo(arquivo);
        return res.status(400).json({ error: 'Esta questão não aceita imagem como resposta.' });
      }

      // Caminho relativo à pasta do servidor, com "/" (ex.: uploads/respostas/r2/777.../q5-....png)
      const valor = path.relative(path.resolve('.'), arquivo.path).split(path.sep).join('/');
      const resultado = roteiroAlunoService.salvarQuestao(id, cleanedCPF, questaoId, Number(req.body.tempo), new Date(), valor);
      triggerSave();
      res.json(resultado);
    } catch (error) {
      descartarArquivo(arquivo);
      responderErroDoRoteiroDoAluno(res, error);
    }
  });
});

// GET /api/classes - Get all classes
app.get('/api/classes', (req: Request, res: Response) => {
  try {
    const allClasses = classes.getAllClasses();
    res.json(allClasses.map(c => c.toJSON()));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch classes' });
  }
});

// POST /api/classes - Add a new class
app.post('/api/classes', (req: Request, res: Response) => {
  try {
    const { topic, semester, year } = req.body;

    if (!topic || !semester || !year) {
      return res.status(400).json({ error: 'Topic, semester, and year are required' });
    }

    const classObj = new Class(topic, semester, year, DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA);
    const newClass = classes.addClass(classObj);
    triggerSave();
    res.status(201).json(newClass.toJSON());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// PUT /api/classes/:id - Update a class
app.put('/api/classes/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { topic, semester, year } = req.body;

    if (!topic || !semester || !year) {
      return res.status(400).json({ error: 'Topic, semester, and year are required' });
    }

    const existingClass = classes.findClassById(id);
    if (!existingClass) {
      return res.status(404).json({ error: 'Class not found' });
    }

    existingClass.setTopic(topic);
    existingClass.setSemester(semester);
    existingClass.setYear(year);

    triggerSave();
    res.json(existingClass.toJSON());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// DELETE /api/classes/:id - Delete a class
app.delete('/api/classes/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const success = classes.removeClass(id);

    if (!success) {
      return res.status(404).json({ error: 'Class not found' });
    }

    triggerSave();
    res.status(204).send();
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// POST /api/classes/:classId/enroll - Enroll a student in a class
app.post('/api/classes/:classId/enroll', (req: Request, res: Response) => {
  try {
    const { classId } = req.params;
    const { studentCPF } = req.body;

    if (!studentCPF) {
      return res.status(400).json({ error: 'Student CPF is required' });
    }

    const classObj = classes.findClassById(classId);
    if (!classObj) {
      return res.status(404).json({ error: 'Class not found' });
    }

    const student = studentSet.findStudentByCPF(cleanCPF(studentCPF));
    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const enrollment = classObj.addEnrollment(student);
    triggerSave();
    res.status(201).json(enrollment.toJSON());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// DELETE /api/classes/:classId/enroll/:studentCPF - Remove student enrollment from a class
app.delete('/api/classes/:classId/enroll/:studentCPF', (req: Request, res: Response) => {
  try {
    const { classId, studentCPF } = req.params;

    const classObj = classes.findClassById(classId);
    if (!classObj) {
      return res.status(404).json({ error: 'Class not found' });
    }

    const cleanedCPF = cleanCPF(studentCPF);
    const success = classObj.removeEnrollment(cleanedCPF);

    if (!success) {
      return res.status(404).json({ error: 'Student not enrolled in this class' });
    }

    triggerSave();
    res.status(204).send();
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// GET /api/classes/:classId/enrollments - Get all enrollments for a class
app.get('/api/classes/:classId/enrollments', (req: Request, res: Response) => {
  try {
    const { classId } = req.params;

    const classObj = classes.findClassById(classId);
    if (!classObj) {
      return res.status(404).json({ error: 'Class not found' });
    }

    const enrollments = classObj.getEnrollments();
    res.json(enrollments.map(e => e.toJSON()));
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// GET /api/classes/:classId/enrollments/:studentCPF/evaluation - Get the student's average and final average for a class
app.get('/api/classes/:classId/enrollments/:studentCPF/evaluation', (req: Request, res: Response) => {
  try {
    const { classId, studentCPF } = req.params;

    const classObj = classes.findClassById(classId);
    if (!classObj) {
      return res.status(404).json({ error: 'Class not found' });
    }

    const cleanedCPF = cleanCPF(studentCPF);
    const enrollment = classObj.findEnrollmentByStudentCPF(cleanedCPF);
    if (!enrollment) {
      return res.status(404).json({ error: 'Student not enrolled in this class' });
    }

    const mediaPreFinal = enrollment.getMediaPreFinal();
    const mediaPosFinal = enrollment.getMediaPosFinal();

    res.json({
      student: enrollment.getStudent().toJSON(),
      average: mediaPreFinal,
      final_average: mediaPosFinal
    });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// PUT /api/classes/:classId/enrollments/:studentCPF/evaluation - Update evaluation for an enrolled student
app.put('/api/classes/:classId/enrollments/:studentCPF/evaluation', (req: Request, res: Response) => {
  try {
    const { classId, studentCPF } = req.params;
    const { goal, grade } = req.body;

    if (!goal) {
      return res.status(400).json({ error: 'Goal is required' });
    }

    const classObj = classes.findClassById(classId);
    if (!classObj) {
      return res.status(404).json({ error: 'Class not found' });
    }

    const cleanedCPF = cleanCPF(studentCPF);
    const enrollment = classObj.findEnrollmentByStudentCPF(cleanedCPF);
    if (!enrollment) {
      return res.status(404).json({ error: 'Student not enrolled in this class' });
    }

    if (grade === '' || grade === null || grade === undefined) {
      enrollment.removeEvaluation(goal);
    } else {
      if (!['MANA', 'MPA', 'MA'].includes(grade)) {
        return res.status(400).json({ error: 'Invalid grade. Must be MANA, MPA, or MA' });
      }
      enrollment.addOrUpdateEvaluation(goal, grade);
    }

    triggerSave();
    res.json(enrollment.toJSON());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// POST api/classes/gradeImport/:classId, usado na feature de importacao de grades
app.post('/api/classes/gradeImport/:classId', upload_dir.single('file'), async (req: express.Request, res: express.Response) => {
  res.status(501).json({ error: "Endpoint ainda não implementado." });
});

// POST /api/response-time-report - Generate statistics for one roteiro
app.post('/api/response-time-report', (req: Request, res: Response) => {
  try {
    const { responses } = req.body || {};

    if (!Array.isArray(responses)) {
      return res.status(400).json({ error: 'Responses must be an array' });
    }

    // A lista recebida representa as respostas de um único roteiro.
    const report = new ResponseTimeReport(responses as StudentResponseData[]);
    res.json(report.generate());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// GET /api/roteiros/:id/respostas-tempo-nota?turmaId= - Dados de entrada do relatório de correlação
// Monta, a partir das respostas reais (roteirosAlunos), a nota (média das notas das questões,
// de 0 a 10) e o tempo (soma dos tempos das questões, em minutos) de cada aluno.
// Entram apenas roteiros respondidos ou enviados com todas as questões corrigidas.
app.get('/api/roteiros/:id/respostas-tempo-nota', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const turmaId = typeof req.query.turmaId === 'string' ? req.query.turmaId : undefined;

    const roteiro = roteiroList.findById(id);
    if (!roteiro) {
      return res.status(404).json({ error: 'Roteiro não encontrado' });
    }

    const questaoIds = roteiro.getQuestaoIds();
    const dados: StudentResponseData[] = roteiroAlunoList
      .getAll()
      .filter(ra => ra.getRoteiroId() === id && (!turmaId || ra.getTurmaId() === turmaId))
      .filter(ra => ra.getStatus() === 'respondido' || ra.getStatus() === 'enviado')
      .filter(ra => questaoIds.length > 0 && questaoIds.every(qId => ra.findResposta(qId)?.getNota() != null))
      .map(ra => {
        const respostas = questaoIds.map(qId => ra.findResposta(qId)!);
        const somaNotas = respostas.reduce((total, r) => total + (r.getNota() as number), 0);
        const somaSegundos = respostas.reduce((total, r) => total + r.getTempo(), 0);
        return {
          studentId: ra.getCpfAluno(),
          name: studentSet.findStudentByCPF(ra.getCpfAluno())?.name ?? ra.getCpfAluno(),
          grade: Math.round((somaNotas / respostas.length) * 100) / 100,
          responseTime: Math.round((somaSegundos / 60) * 100) / 100
        };
      });

    res.json(dados);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// GET /api/classes/:classId/report - Generate statistics report for a class
app.get('/api/classes/:classId/report', (req: Request, res: Response) => {
  try {
    const { classId } = req.params;

    const classObj = classes.findClassById(classId);
    if (!classObj) {
      return res.status(404).json({ error: 'Class not found' });
    }

    const report = new Report(classObj);
    res.json(report.toJSON());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// GET /api/roteiros - Get all roteiros (optional ?turma= filter)
app.get('/api/roteiros', (req: Request, res: Response) => {
  try {
    const turma = typeof req.query.turma === 'string' ? req.query.turma : undefined;
    const lista = turma
      ? roteiroService.getRoteiroList().listByTitulo(turma)
      : roteiroService.getRoteiroList().getAll();
    res.json(lista.map(r => r.toJSON()));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch roteiros' });
  }
});

// POST /api/roteiros - Create a new roteiro
app.post('/api/roteiros', (req: Request, res: Response) => {
  try {
    const novoRoteiro = roteiroService.inserirRoteiro(req.body);
    triggerSave();
    res.status(201).json(novoRoteiro.toJSON());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// PUT /api/roteiros/:id - Update an existing roteiro
app.put('/api/roteiros/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const atualizado = roteiroService.atualizarRoteiro(id, req.body);
    triggerSave();
    res.json(atualizado.toJSON());
  } catch (error) {
    const message = (error as Error).message;
    const status = message === 'Roteiro não encontrado' ? 404 : 400;
    res.status(status).json({ error: message });
  }
});

// DELETE /api/roteiros/:id - Delete a roteiro
app.delete('/api/roteiros/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const removido = roteiroService.removerRoteiro(id);
    if (!removido) {
      return res.status(404).json({ error: 'Roteiro não encontrado' });
    }
    triggerSave();
    res.status(204).send();
  } catch (error) {
    const message = (error as Error).message;
    const status = message === 'Roteiro não encontrado' ? 404 : 400;
    res.status(status).json({ error: message });
  }
});

// GET /api/questoes - Get the question bank (optional ?busca= filter by title)
app.get('/api/questoes', (req: Request, res: Response) => {
  try {
    const busca = typeof req.query.busca === 'string' ? req.query.busca : undefined;
    res.json(questaoService.listarQuestoes(busca).map(q => q.toJSON()));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch questions' });
  }
});

// POST /api/questoes - Create a new question in the bank
app.post('/api/questoes', (req: Request, res: Response) => {
  try {
    const novaQuestao = questaoService.inserirQuestao(req.body);
    triggerSave();
    res.status(201).json(novaQuestao.toJSON());
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// PUT /api/questoes/:id - Update a question of the bank
app.put('/api/questoes/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const atualizada = questaoService.atualizarQuestao(id, req.body);
    triggerSave();
    res.json(atualizada.toJSON());
  } catch (error) {
    const message = (error as Error).message;
    const status = message === 'Questão não encontrada' ? 404 : 400;
    res.status(status).json({ error: message });
  }
});

// DELETE /api/questoes/:id - Delete a question not used by any roteiro
app.delete('/api/questoes/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    questaoService.removerQuestao(id);
    triggerSave();
    res.status(204).send();
  } catch (error) {
    const message = (error as Error).message;
    const status = message === 'Questão não encontrada' ? 404 : 400;
    res.status(status).json({ error: message });
  }
});

// ---------- Relatório de desempenho do roteiro ----------

// GET /api/relatorio-roteiro?turmaAtual=...&roteiro=...&passadas=...&passadas=...
// As turmas vão pelo id (topic-year-semester) e o roteiro pelo título, que identifica
// o "mesmo roteiro" em turmas de semestres diferentes
// Compara o desempenho da turma atual no roteiro com a média das turmas passadas
app.get('/api/relatorio-roteiro', (req: Request, res: Response) => {
  try {
    const turmaAtual = String(req.query.turmaAtual || '');
    const roteiro = String(req.query.roteiro || '');
    const passadasParam = req.query.passadas;
    const passadas = passadasParam === undefined ? [] : ([] as any[]).concat(passadasParam).map(String);

    const linhas = comparacaoService.comparar(turmaAtual, roteiro, passadas);
    res.json(linhas);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// Apoio aos testes de aceitação do relatório (Cucumber e Cypress), desligado em produção.
// O relatório lê as respostas corrigidas dos alunos (roteirosAlunos). Enquanto "Corrigir roteiros"
// não existe, os testes gravam essas respostas por aqui, como o cadastro direto autorizado pelo professor.
if (process.env.NODE_ENV !== 'production') {
  const UM_DIA = 24 * 60 * 60 * 1000;

  // POST /api/relatorio-roteiro/teste/respostas-corrigidas
  // body: { roteiroId, studentCPF, turmaId, notas: number[] (uma por questão, na ordem do roteiro), diasAteEnvio }
  app.post('/api/relatorio-roteiro/teste/respostas-corrigidas', (req: Request, res: Response) => {
    try {
      const { roteiroId, studentCPF, turmaId, notas, diasAteEnvio } = req.body;

      const roteiroDoTeste = roteiroList.findById(roteiroId);
      if (!roteiroDoTeste) {
        return res.status(404).json({ error: 'Roteiro não encontrado' });
      }

      const questaoIds = roteiroDoTeste.getQuestaoIds();
      if (!Array.isArray(notas) || notas.length !== questaoIds.length) {
        return res.status(400).json({ error: 'Informe uma nota para cada questão do roteiro' });
      }

      const respostas = questaoIds.map((questaoId, i) => new RespostaQuestao(questaoId, 'resposta', 0, notas[i]));
      const dataEnvio = new Date(Date.parse(roteiroDoTeste.getDataAbertura()) + Number(diasAteEnvio) * UM_DIA);
      roteiroAlunoList.add(new RoteiroAluno(roteiroId, cleanCPF(studentCPF || ''), turmaId, 'enviado', dataEnvio, respostas));
      res.status(201).send();
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  // DELETE /api/relatorio-roteiro/teste/respostas-corrigidas/:roteiroId - Apaga as respostas do roteiro
  app.delete('/api/relatorio-roteiro/teste/respostas-corrigidas/:roteiroId', (req: Request, res: Response) => {
    const outras = roteiroAlunoList.getAll().filter(ra => ra.getRoteiroId() !== req.params.roteiroId);
    roteiroAlunoList.clear();
    outras.forEach(ra => roteiroAlunoList.add(ra));
    res.status(204).send();
  });
}

// Rotas de apoio aos testes de aceitação (não existem em produção)
if (process.env.NODE_ENV !== 'production') {
  // Descarta o que está em memória e volta ao estado gravado no arquivo de dados
  const recarregarDadosDoArquivo = (): void => {
    studentSet.getAllStudents().forEach(student => studentSet.removeStudent(student.getCPF()));
    classes.getAllClasses().forEach(classObj => classes.removeClass(classObj.getClassId()));
    questaoList.clear();
    roteiroList.clear();
    roteiroAlunoList.clear();
    monitorList.getAll().forEach(m => monitorList.remove(m.getId()));
    alocacaoList.getAll().forEach(a => alocacaoList.remove(a.getAluno().getCPF(), a.getClassId()));
    loadDataFromFile();
  };

  // Início do cenário: pausa a gravação, para o teste não alterar o arquivo de dados
  app.post('/api/teste/iniciar', (_req: Request, res: Response) => {
    recarregarDadosDoArquivo(); // descarta sobras de um teste interrompido
    persistenciaPausada = true;
    res.status(204).send();
  });

  // Fim do cenário: desfaz em memória tudo o que o teste fez e volta a gravar
  app.post('/api/teste/encerrar', (_req: Request, res: Response) => {
    recarregarDadosDoArquivo();
    persistenciaPausada = false;
    res.status(204).send();
  });

  // Progresso do aluno no roteiro (nenhuma rota do sistema devolve os tempos de cada questão)
  app.get('/api/teste/roteiros/:id/progressos/:cpf', (req: Request, res: Response) => {
    const progresso = roteiroAlunoList.findBy(req.params.id, cleanCPF(req.params.cpf));
    if (!progresso) {
      return res.status(404).json({ error: 'Progresso não encontrado' });
    }
    res.json(progresso.toJSON());
  });
}

// Allocation & Monitor stub routes
app.use('/api', createAlocacaoRouter({
  classes,
  studentSet,
  monitorList,
  alocacaoList,
  alocacaoService,
  triggerSave
}));

// Export the app for testing
export {
  app,
  studentSet,
  classes,
  roteiroService,
  questaoList,
  roteiroList,
  roteiroAlunoList,
  monitorList,
  alocacaoList
};

// Only start the server if this file is run directly (not imported for testing)
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}