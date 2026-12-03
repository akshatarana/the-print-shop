import mongoose from 'mongoose';
import { Job, Migration, Role } from '../models';
import { logger } from '../utils/logger';
import { NEXT_ACTION_BY_STAGE } from '../services/workflowService';

/**
 * Database migrations. MongoDB has no fixed schema, so migrations here are for data changes
 * and indexes that existing databases need when the code changes (new defaults, renamed
 * fields, back-filled values). New collections and fields need no migration.
 *
 * Rules: never edit or reorder a migration once it has shipped; add a new one with the next
 * id instead. Each `up` must be safe to run again (idempotent) in case it was interrupted.
 */
export interface MigrationDef {
  id: string;
  description: string;
  up: () => Promise<void>;
}

export const MIGRATIONS: MigrationDef[] = [
  {
    id: '2026-12-03-001-sync-indexes',
    description: 'Create any indexes the models declare that the database does not have yet (e.g. jobs.legacyRef)',
    up: async () => {
      for (const m of Object.values(mongoose.models)) await m.createIndexes();
    },
  },
  {
    id: '2026-12-03-002-role-customized-flag',
    description: 'Mark existing roles as using the default permissions (role editor added)',
    up: async () => {
      await Role.updateMany({ customized: { $exists: false } }, { $set: { customized: false } });
    },
  },
  {
    id: '2026-12-03-003-job-next-action',
    description: 'Fill in a "next action" for active jobs that have none',
    up: async () => {
      for (const [stage, action] of Object.entries(NEXT_ACTION_BY_STAGE)) {
        await Job.updateMany({ stage, $or: [{ nextAction: null }, { nextAction: '' }] }, { $set: { nextAction: action } });
      }
    },
  },
];

/** Applies every migration that has not run yet, in order. Returns the ids applied. */
export async function runMigrations(list: MigrationDef[] = MIGRATIONS, log: (m: string) => void = (m) => logger.info(m)) {
  const done = new Set((await Migration.find().select('_id').lean()).map((m) => String(m._id)));
  const applied: string[] = [];
  for (const m of list) {
    if (done.has(m.id)) continue;
    const t = Date.now();
    log(`Migration ${m.id}: ${m.description}`);
    await m.up();
    await Migration.create({ _id: m.id, description: m.description, durationMs: Date.now() - t });
    applied.push(m.id);
  }
  if (applied.length) log(`Applied ${applied.length} migration(s)`);
  return applied;
}

export async function migrationStatus(list: MigrationDef[] = MIGRATIONS) {
  const rows = await Migration.find().lean();
  const byId = new Map(rows.map((r) => [String(r._id), r]));
  return list.map((m) => ({ id: m.id, description: m.description, appliedAt: byId.get(m.id)?.appliedAt ?? null }));
}
