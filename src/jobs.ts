// One Durable Object per judge job: remembers who started it and, once the workflow reports
// back, the verdict. SQLite-backed, so it works on the Workers Free plan.

import { DurableObject } from 'cloudflare:workers';
import type { JudgeResult, Progress } from './shared';

export interface JobRecord {
  owner: string;
  lesson: string;
  mode: 'run' | 'submit';
  code: string;
  createdAt: number;
  result?: JudgeResult;
  /** Set once an accepted submission has been written to the student's Drive. */
  saved?: boolean;
  saveError?: string;
  progress?: Progress;
}

export interface JobStore {
  create(rec: JobRecord): Promise<void>;
  get(): Promise<JobRecord | null>;
  complete(result: JudgeResult): Promise<boolean>;
  markSaved(update: Pick<JobRecord, 'saved' | 'saveError' | 'progress'>): Promise<void>;
}

export class Jobs extends DurableObject implements JobStore {
  async create(rec: JobRecord): Promise<void> {
    await this.ctx.storage.put('job', rec);
    // housekeeping: forget the job a day later
    await this.ctx.storage.setAlarm(Date.now() + 24 * 3600 * 1000);
  }

  async get(): Promise<JobRecord | null> {
    return (await this.ctx.storage.get<JobRecord>('job')) ?? null;
  }

  async complete(result: JudgeResult): Promise<boolean> {
    const rec = await this.get();
    if (!rec || rec.result) return false; // unknown job, or a duplicate callback
    await this.ctx.storage.put('job', { ...rec, result });
    return true;
  }

  async markSaved(update: Pick<JobRecord, 'saved' | 'saveError' | 'progress'>): Promise<void> {
    const rec = await this.get();
    if (rec) await this.ctx.storage.put('job', { ...rec, ...update });
  }

  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}
