export enum StatusMonitor {
  DISPONIVEL = 'Disponível',
  INDISPONIVEL = 'Indisponível'
}

export class Monitor {
  constructor(
    private id: string,
    private name: string,
    private email: string,
    private status: StatusMonitor = StatusMonitor.DISPONIVEL
  ) {
    if (!id || !name || !email) {
      throw new Error('ID, nome e email do monitor são obrigatórios');
    }
  }

  getId(): string {
    return this.id;
  }

  getName(): string {
    return this.name;
  }

  getEmail(): string {
    return this.email;
  }

  getStatus(): StatusMonitor {
    return this.status;
  }

  setStatus(status: StatusMonitor): void {
    this.status = status;
  }

  isDisponivel(): boolean {
    return this.status === StatusMonitor.DISPONIVEL;
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      email: this.email,
      status: this.status
    };
  }

  static fromJSON(data: { id: string; name: string; email: string; status?: StatusMonitor }): Monitor {
    return new Monitor(
      data.id,
      data.name,
      data.email,
      data.status ?? StatusMonitor.DISPONIVEL
    );
  }
}

export class MonitorList {
  private monitors: Monitor[] = [];

  add(monitor: Monitor): Monitor {
    if (this.findById(monitor.getId())) { //impedir dois monitores com o mesmo ID
      throw new Error('Monitor com este ID já existe');
    }
    this.monitors.push(monitor);
    return monitor;
  }

  remove(id: string): boolean {
    const index = this.monitors.findIndex(m => m.getId() === id);
    if (index === -1) return false;
    this.monitors.splice(index, 1);
    return true;
  }

  findById(id: string): Monitor | undefined {
    return this.monitors.find(m => m.getId() === id);
  }

  getAll(): Monitor[] {
    return [...this.monitors];
  }

  getDisponiveis(): Monitor[] {
    return this.monitors.filter(m => m.isDisponivel());
  }
}