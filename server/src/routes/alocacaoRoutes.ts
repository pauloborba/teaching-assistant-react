import { Router, Request, Response } from 'express';
import { Classes } from '../models/Classes';
import { StudentSet } from '../models/StudentSet';
import { MonitorList, StatusMonitor } from '../models/Monitor';
import { AlocacaoList } from '../models/Alocacao';
import { AlocacaoService, CriterioOrdenacao } from '../services/AlocacaoService';

interface AlocacaoRouterDeps {
  classes: Classes;
  studentSet: StudentSet;
  monitorList: MonitorList;
  alocacaoList: AlocacaoList;
  alocacaoService: AlocacaoService;
  triggerSave: () => void;
}

const cleanCPF = (cpf: string): string => cpf.replace(/[.-]/g, '');

export function createAlocacaoRouter({
  classes,
  studentSet,
  monitorList,
  alocacaoList,
  alocacaoService,
  triggerSave
}: AlocacaoRouterDeps): Router {
  const router = Router();

  // STUB: consulta de monitores pré-cadastrados (seed/app-data.json)

  // GET /api/monitores (leitura)
  router.get('/monitores', (req: Request, res: Response) => {
    try {
      const apenasDisponiveis = req.query.disponiveis === 'true';
      const monitores = apenasDisponiveis
        ? alocacaoService.consultarMonitoresDisponiveis() // devolve apenas monitores disponíveis
        : monitorList.getAll(); // devolve todos os monitores
      res.json(monitores.map(m => m.toJSON()));
    } catch (error) {
      res.status(500).json({ error: 'Falha ao buscar monitores' });
    }
  });

  // STUB: altera a disponibilidade de um monitor para setup/restauração nos testes
  router.patch('/monitores/:id/status', (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { status } = req.body;

      const monitor = monitorList.findById(id);
      if (!monitor) {
        return res.status(404).json({ error: 'Monitor não encontrado' });
      }

      if (status !== StatusMonitor.DISPONIVEL && status !== StatusMonitor.INDISPONIVEL) {
        return res.status(400).json({ error: 'Status inválido' });
      }

      monitor.setStatus(status);
      triggerSave();
      res.json(monitor.toJSON());
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });


  //consultas de alocacao
  // GET /api/classes/:classId/alocacoes - Lista alocações e status dos alunos da turma
  router.get('/classes/:classId/alocacoes', (req: Request, res: Response) => {
    try {
      const { classId } = req.params;
      const classObj = classes.findClassById(classId);
      if (!classObj) {
        return res.status(404).json({ error: 'Class not found' });
      }

      const alocacoes = alocacaoList.getByClass(classObj.getClassId()).map(a => a.toJSON());
      const alunosStatus = classObj.getEnrollments().map(enrollment => {
        const student = enrollment.getStudent();
        const alocacao = alocacaoList.findByAlunoAndClass(student.getCPF(), classObj.getClassId());
        return {
          student: student.toJSON(),
          status: alocacaoService.getStatusAluno(classObj, student.getCPF()),
          monitor: alocacao ? alocacao.getMonitor().toJSON() : null
        };
      });

      res.json({ alocacoes, alunosStatus });
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  // GET /api/classes/:classId/alocacoes/monitor/:monitorId - Visão do monitor: seus alunos na turma
  router.get('/classes/:classId/alocacoes/monitor/:monitorId', (req: Request, res: Response) => {
    try {
      const { classId, monitorId } = req.params;
      const classObj = classes.findClassById(classId);
      if (!classObj) {
        return res.status(404).json({ error: 'Class not found' });
      }

      const monitor = monitorList.findById(monitorId);
      if (!monitor) {
        return res.status(404).json({ error: 'Monitor não encontrado' });
      }

      const alunos = alocacaoList //filtra as alocações da turma para o monitor específico e retorna os alunos alocados
        .getByMonitorAndClass(monitorId, classObj.getClassId())
        .map(a => a.getAluno().toJSON());

      res.json({ monitor: monitor.toJSON(), alunos });
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  // GET /api/classes/:classId/alocacoes/aluno/:studentCPF - Visão do aluno: seu monitor na turma
  router.get('/classes/:classId/alocacoes/aluno/:studentCPF', (req: Request, res: Response) => {
    try {
      const { classId, studentCPF } = req.params;
      const classObj = classes.findClassById(classId);
      if (!classObj) {
        return res.status(404).json({ error: 'Class not found' });
      }

      const cleanedCPF = cleanCPF(studentCPF);
      const alocacao = alocacaoList.findByAlunoAndClass(cleanedCPF, classObj.getClassId());

      res.json({
        studentCPF: cleanedCPF,
        status: alocacaoService.getStatusAluno(classObj, cleanedCPF),
        monitor: alocacao ? alocacao.getMonitor().toJSON() : null
      });
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  //Comandos de alocação(escrita/alteracao de estado)
  // POST /api/classes/:classId/alocacoes/manual - Aloca manualmente um aluno a um monitor
  router.post('/classes/:classId/alocacoes/manual', (req: Request, res: Response) => {
    try {
      const { classId } = req.params;
      const { studentCPF, monitorId } = req.body;

      if (!studentCPF || !monitorId) {
        return res.status(400).json({ error: 'studentCPF e monitorId são obrigatórios' });
      }

      const classObj = classes.findClassById(classId);
      if (!classObj) {
        return res.status(404).json({ error: 'Class not found' });
      }

      const student = studentSet.findStudentByCPF(cleanCPF(studentCPF));
      if (!student) {
        return res.status(404).json({ error: 'Aluno não encontrado' });
      }

      const monitor = monitorList.findById(monitorId);
      if (!monitor) {
        return res.status(404).json({ error: 'Monitor não encontrado' });
      }

      const alocacao = alocacaoService.alocarManualmente(classObj, student, monitor);
      triggerSave();
      res.status(201).json(alocacao.toJSON());
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  // POST /api/classes/:classId/alocacoes/automatica - Executa alocação automática ('Aleatória' ou 'Alfabética')
  router.post('/classes/:classId/alocacoes/automatica', (req: Request, res: Response) => {
    try {
      const { classId } = req.params;
      const { tipo } = req.body as { tipo?: CriterioOrdenacao };

      const classObj = classes.findClassById(classId);
      if (!classObj) {
        return res.status(404).json({ error: 'Class not found' });
      }

      if (tipo !== 'Alfabética' && tipo !== 'Aleatória') {
        return res.status(400).json({ error: 'Tipo inválido. Use "Alfabética" ou "Aleatória"' });
      }

      const alocacoes = alocacaoService.alocarAutomaticamente(classObj, tipo);
      triggerSave();
      res.status(201).json(alocacoes.map(a => a.toJSON()));
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  // PUT /api/classes/:classId/alocacoes/:studentCPF/transferir - Transfere aluno para outro monitor
  router.put('/classes/:classId/alocacoes/:studentCPF/transferir', (req: Request, res: Response) => {
    try {
      const { classId, studentCPF } = req.params;
      const { novoMonitorId } = req.body;

      if (!novoMonitorId) {
        return res.status(400).json({ error: 'novoMonitorId é obrigatório' });
      }

      const classObj = classes.findClassById(classId);
      if (!classObj) {
        return res.status(404).json({ error: 'Class not found' });
      }

      const novoMonitor = monitorList.findById(novoMonitorId);
      if (!novoMonitor) {
        return res.status(404).json({ error: 'Monitor não encontrado' });
      }

      const alocacao = alocacaoService.transferirAlocacao(
        classObj,
        cleanCPF(studentCPF),
        novoMonitor
      );
      triggerSave();
      res.json(alocacao.toJSON());
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  // DELETE /api/classes/:classId/alocacoes/:studentCPF - Remove a alocação de um aluno
  router.delete('/classes/:classId/alocacoes/:studentCPF', (req: Request, res: Response) => {
    try {
      const { classId, studentCPF } = req.params;

      const classObj = classes.findClassById(classId);
      if (!classObj) {
        return res.status(404).json({ error: 'Class not found' });
      }

      alocacaoService.removerAlocacao(classObj, cleanCPF(studentCPF));
      triggerSave();
      res.status(204).send();
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
    }
  });

  return router;
}