import request from 'supertest';
import { app, studentSet, classes, monitorList, alocacaoList } from '../server';
import { Monitor, StatusMonitor } from '../models/Monitor';

describe('Server API - Alocação de Alunos a Monitores (Testes de Aceitação)', () => {
  let classId: string;

  const limparRepositorios = () => {
    alocacaoList.getAll().forEach(a => { // essa dupla remoção é do CPF(com pontos e traçosou so numeros)
        const cpf = a.getAluno().getCPF();
        alocacaoList.remove(cpf, a.getClassId());
        alocacaoList.remove(cpf.replace(/\D/g, ''), a.getClassId());
    });
    studentSet.getAllStudents().forEach(s => studentSet.removeStudent(s.getCPF()));
    classes.getAllClasses().forEach(c => classes.removeClass(c.getClassId()));
    monitorList.getAll().forEach(m => monitorList.remove(m.getId()));
  };

  beforeEach(async () => {
    limparRepositorios();

    // Seed de monitores para os testes de aceitação
    monitorList.add(new Monitor('m1', 'Lucas Silva', 'lucas@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    monitorList.add(new Monitor('m2', 'Maria Oliveira', 'maria@cin.ufpe.br', StatusMonitor.DISPONIVEL));
    monitorList.add(new Monitor('m3', 'Pedro Santos', 'pedro@cin.ufpe.br', StatusMonitor.INDISPONIVEL));

    // Cria uma turma padrão via API
    const classRes = await request(app)
      .post('/api/classes')
      .send({ topic: 'Engenharia de Software', semester: 1, year: 2026 })
      .expect(201);

    classId = classRes.body.id;
  });
  
  // Função auxiliar para cadastrar e matricular um aluno em uma turma
  const cadastrarEMatricularAluno = async (name: string, cpf: string, email: string) => {
    await request(app)// cadastra aluno
      .post('/api/students')
      .send({ name, cpf, email })
      .expect(201);

    await request(app) //matricula  na turma
      .post(`/api/classes/${classId}/enroll`)
      .send({ studentCPF: cpf })
      .expect(201);
  };

  describe('GET /api/monitores - Consulta de Monitores (Stub)', () => {
    test('deve listar todos os monitores cadastrados', async () => {
      const res = await request(app).get('/api/monitores').expect(200);

      expect(res.body).toHaveLength(3);
      expect(res.body.map((m: any) => m.name)).toEqual([
        'Lucas Silva',
        'Maria Oliveira',
        'Pedro Santos'
      ]);
    });

    test('deve filtrar apenas os monitores disponíveis quando ?disponiveis=true', async () => {
      const res = await request(app).get('/api/monitores?disponiveis=true').expect(200);

      expect(res.body).toHaveLength(2);
      expect(res.body.every((m: any) => m.status === 'Disponível')).toBe(true);
    });
  });

  describe('POST /api/classes/:classId/alocacoes/manual - Alocação Manual', () => {
    test('Cenário: Alocar manualmente aluno matriculado a um monitor disponível', async () => {
      await cadastrarEMatricularAluno('Ana Costa', '11122233344', 'ana@cin.ufpe.br');

      const res = await request(app)
        .post(`/api/classes/${classId}/alocacoes/manual`)
        .send({ studentCPF: '111.222.333-44', monitorId: 'm1' })
        .expect(201);

      expect(res.body.classId).toBe(classId);
      expect(res.body.aluno.cpf).toBe('111.222.333-44');
      expect(res.body.monitor.id).toBe('m1');

      // Verifica o status atualizado na listagem da turma
      const listRes = await request(app)
        .get(`/api/classes/${classId}/alocacoes`)
        .expect(200);

      expect(listRes.body.alunosStatus).toHaveLength(1);
      expect(listRes.body.alunosStatus[0].status).toBe('Alocado');
      expect(listRes.body.alunosStatus[0].monitor.name).toBe('Lucas Silva');
    });

    test('Cenário: Impedir alocação em monitor indisponível', async () => {
      await cadastrarEMatricularAluno('Ana Costa', '11122233344', 'ana@cin.ufpe.br');

      const res = await request(app)
        .post(`/api/classes/${classId}/alocacoes/manual`)
        .send({ studentCPF: '11122233344', monitorId: 'm3' })
        .expect(400);

      expect(res.body.error).toBe('O monitor não está disponível');
    });

    test('Cenário: Impedir que o mesmo aluno seja alocado duas vezes na mesma turma', async () => {
      await cadastrarEMatricularAluno('Ana Costa', '11122233344', 'ana@cin.ufpe.br');

      await request(app)
        .post(`/api/classes/${classId}/alocacoes/manual`)
        .send({ studentCPF: '11122233344', monitorId: 'm1' })
        .expect(201);

      const res = await request(app)
        .post(`/api/classes/${classId}/alocacoes/manual`)
        .send({ studentCPF: '11122233344', monitorId: 'm2' })
        .expect(400);

      expect(res.body.error).toBe('O aluno já possui um monitor alocado nesta disciplina');
    });

    test('Cenário: Impedir alocação de aluno que não está matriculado na turma', async () => {
      await request(app)
        .post('/api/students')
        .send({ name: 'Carlos Lima', cpf: '55566677788', email: 'carlos@cin.ufpe.br' })
        .expect(201);

      const res = await request(app)
        .post(`/api/classes/${classId}/alocacoes/manual`)
        .send({ studentCPF: '55566677788', monitorId: 'm1' })
        .expect(400);

      expect(res.body.error).toBe('Aluno não está matriculado nesta turma');
    });
    
    test('Cenário: Retornar 404 quando a turma não existe', async () => {
      const res = await request(app)
        .post('/api/classes/turma-inexistente/alocacoes/manual')
        .send({ studentCPF: '11122233344', monitorId: 'm1' })
        .expect(404);

      expect(res.body.error).toBe('Class not found');
    });
  });

  describe('POST /api/classes/:classId/alocacoes/automatica - Alocação Automática e Mista', () => {
    test('Cenário: Alocação automática alfabética distribui alunos em ordem de nome entre monitores disponíveis', async () => {
      await cadastrarEMatricularAluno('Zélia Ferreira', '10000000001', 'zelia@cin.ufpe.br');
      await cadastrarEMatricularAluno('Arthur Mendes', '10000000002', 'arthur@cin.ufpe.br');
      await cadastrarEMatricularAluno('Bruno Dias', '10000000003', 'bruno@cin.ufpe.br');
      await cadastrarEMatricularAluno('Camila Rocha', '10000000004', 'camila@cin.ufpe.br');

      const res = await request(app)
        .post(`/api/classes/${classId}/alocacoes/automatica`)
        .send({ tipo: 'Alfabética' })
        .expect(201);

      expect(res.body).toHaveLength(4);
      // Nenhum aluno deve ir para o monitor indisponível (m3)
      expect(res.body.some((a: any) => a.monitor.id === 'm3')).toBe(false);

      const porMonitor = res.body.reduce((acc: Record<string, string[]>, a: any) => {
        acc[a.monitor.id] = acc[a.monitor.id] || [];
        acc[a.monitor.id].push(a.aluno.name);
        return acc;
      }, {});

      expect(porMonitor['m1']).toEqual(['Arthur Mendes', 'Camila Rocha']);
expect(porMonitor['m2']).toEqual(['Bruno Dias', 'Zélia Ferreira']);
    });

    test('Cenário: Distribuição de sobra com 43 alunos e 5 monitores (3 com 9 e 2 com 8)', async () => {
      // Adiciona mais 3 monitores disponíveis aos 2 já existentes (total = 5 disponíveis)
      monitorList.add(new Monitor('m4', 'Rafael Souza', 'rafael@cin.ufpe.br', StatusMonitor.DISPONIVEL));
      monitorList.add(new Monitor('m5', 'Juliana Alves', 'juliana@cin.ufpe.br', StatusMonitor.DISPONIVEL));
      monitorList.add(new Monitor('m6', 'Fernanda Lima', 'fernanda@cin.ufpe.br', StatusMonitor.DISPONIVEL));

      for (let i = 1; i <= 43; i++) {
        const cpf = String(20000000000 + i);
        await cadastrarEMatricularAluno(`Aluno ${String(i).padStart(2, '0')}`, cpf, `aluno${i}@cin.ufpe.br`);
      }

      const res = await request(app)
        .post(`/api/classes/${classId}/alocacoes/automatica`)
        .send({ tipo: 'Aleatória' })
        .expect(201);

      expect(res.body).toHaveLength(43);

      const contagens = Object.values(
        res.body.reduce((acc: Record<string, number>, a: any) => {
          acc[a.monitor.id] = (acc[a.monitor.id] || 0) + 1;
          return acc;
        }, {})
      ).sort((a: any, b: any) => b - a);

      expect(contagens).toEqual([9, 9, 9, 8, 8]);
    });

    test('Cenário: Alocação mista preserva quem já foi alocado manualmente e distribui apenas os restantes', async () => {
      await cadastrarEMatricularAluno('Aluno 1', '30000000001', 'a1@cin.ufpe.br');
      await cadastrarEMatricularAluno('Aluno 2', '30000000002', 'a2@cin.ufpe.br');
      await cadastrarEMatricularAluno('Aluno 3', '30000000003', 'a3@cin.ufpe.br');

      // Aloca Aluno 1 manualmente no monitor m2
      await request(app)
        .post(`/api/classes/${classId}/alocacoes/manual`)
        .send({ studentCPF: '30000000001', monitorId: 'm2' })
        .expect(201);

      // Roda alocação automática para os 2 alunos restantes
      const autoRes = await request(app)
        .post(`/api/classes/${classId}/alocacoes/automatica`)
        .send({ tipo: 'Alfabética' })
        .expect(201);

      expect(autoRes.body).toHaveLength(2);

      // Confirma que Aluno 1 continuou com m2
      const aluno1Res = await request(app)
        .get(`/api/classes/${classId}/alocacoes/aluno/30000000001`)
        .expect(200);

      expect(aluno1Res.body.monitor.id).toBe('m2');
    });

    test('deve recusar tipo de alocação automática inválido com status 400', async () => {
      const res = await request(app)
        .post(`/api/classes/${classId}/alocacoes/automatica`)
        .send({ tipo: 'Invalida' })
        .expect(400);

      expect(res.body.error).toContain('Tipo inválido');
    });
  });

  describe('PUT e DELETE - Transferência, Remoção e Consultas por Perfil', () => {
    test('Cenário: Transferir aluno alocado para outro monitor disponível', async () => {
      await cadastrarEMatricularAluno('Beatriz Melo', '40000000001', 'beatriz@cin.ufpe.br');

      await request(app)
        .post(`/api/classes/${classId}/alocacoes/manual`)
        .send({ studentCPF: '40000000001', monitorId: 'm1' })
        .expect(201);

      const transferRes = await request(app)
        .put(`/api/classes/${classId}/alocacoes/40000000001/transferir`)
        .send({ novoMonitorId: 'm2' })
        .expect(200);

      expect(transferRes.body.monitor.id).toBe('m2');
      expect(transferRes.body.monitor.name).toBe('Maria Oliveira');
    });

    test('Cenário: Remover alocação deixa aluno "Não alocado" e mantém status do monitor inalterado', async () => {
      await cadastrarEMatricularAluno('Beatriz Melo', '40000000001', 'beatriz@cin.ufpe.br');

      await request(app)
        .post(`/api/classes/${classId}/alocacoes/manual`)
        .send({ studentCPF: '40000000001', monitorId: 'm1' })
        .expect(201);

      await request(app)
        .delete(`/api/classes/${classId}/alocacoes/40000000001`)
        .expect(204);

      // Aluno volta a ficar "Não alocado"
      const alunoRes = await request(app)
        .get(`/api/classes/${classId}/alocacoes/aluno/40000000001`)
        .expect(200);

      expect(alunoRes.body.status).toBe('Não Alocado');
      expect(alunoRes.body.monitor).toBeNull();

      // Status do monitor permanece "Disponível"
      const monitoresRes = await request(app).get('/api/monitores').expect(200);
      const m1 = monitoresRes.body.find((m: any) => m.id === 'm1');
      expect(m1.status).toBe('Disponível');
    });

    test('Cenário: Monitor consulta seus alunos e aluno consulta seu monitor na turma', async () => {
      await cadastrarEMatricularAluno('Aluno A', '50000000001', 'a@cin.ufpe.br');
      await cadastrarEMatricularAluno('Aluno B', '50000000002', 'b@cin.ufpe.br');

      await request(app)
        .post(`/api/classes/${classId}/alocacoes/manual`)
        .send({ studentCPF: '50000000001', monitorId: 'm1' })
        .expect(201);

      await request(app)
        .post(`/api/classes/${classId}/alocacoes/manual`)
        .send({ studentCPF: '50000000002', monitorId: 'm1' })
        .expect(201);

      // Visão do monitor
      const monitorView = await request(app)
        .get(`/api/classes/${classId}/alocacoes/monitor/m1`)
        .expect(200);

      expect(monitorView.body.monitor.name).toBe('Lucas Silva');
      expect(monitorView.body.alunos).toHaveLength(2);

      // Visão do aluno
      const alunoView = await request(app)
        .get(`/api/classes/${classId}/alocacoes/aluno/50000000001`)
        .expect(200);

      expect(alunoView.body.status).toBe('Alocado');
      expect(alunoView.body.monitor.name).toBe('Lucas Silva');
    });
  });
});