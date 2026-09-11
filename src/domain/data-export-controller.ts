import type { DataExport } from '@/data/repositories/data-export-repository';

export type ExportResult = { accountId: string; operationId: number; data: DataExport; json: string; fileName: string };

/** Owns operation identity so stale async responses can never replace a newer/account result. */
export class DataExportController {
  private operationId = 0;
  private accountId: string | null = null;
  private result: ExportResult | null = null;

  constructor(private readonly generate: (accountId: string) => Promise<DataExport>) {}

  setAccount(accountId: string | null) {
    if (accountId === this.accountId) return;
    this.accountId = accountId;
    this.operationId += 1;
    this.result = null;
  }

  async run() {
    if (!this.accountId) throw new Error('Entre na conta para exportar seus dados.');
    const accountId = this.accountId;
    const operationId = ++this.operationId;
    const data = await this.generate(accountId);
    this.assertCurrent(accountId, operationId);
    const stamp = data.export_completed_at.replace(/[:.]/g, '-');
    const result = { accountId, operationId, data, json: `${JSON.stringify(data, null, 2)}\n`, fileName: `tcdf-study-export-${stamp}.json` };
    this.result = result;
    return result;
  }

  current(accountId: string) {
    if (!this.result) throw new Error('Gere uma nova exportação JSON.');
    this.assertCurrent(accountId, this.result.operationId);
    return this.result;
  }

  private assertCurrent(accountId: string, operationId: number) {
    if (this.accountId !== accountId || this.operationId !== operationId) throw new Error('A conta ou a operação mudou. Gere uma nova exportação.');
  }
}
