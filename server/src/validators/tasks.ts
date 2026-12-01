import { z } from 'zod';
import { PRIORITIES, TASK_STATUSES } from '../models/common';
import { optDate, optionalObjectId, optStr, reqStr } from './common';

export const createTaskSchema = z.object({
  title: reqStr(200),
  description: optStr(4000),
  assignee: optionalObjectId,
  startDate: optDate,
  deadline: optDate,
  priority: z.enum(PRIORITIES).default('normal'),
});
export const updateTaskSchema = z
  .object({
    title: reqStr(200),
    description: optStr(4000),
    assignee: optionalObjectId,
    startDate: optDate,
    deadline: optDate,
    priority: z.enum(PRIORITIES),
    status: z.enum(TASK_STATUSES),
    blockerNote: optStr(2000),
    completionNotes: optStr(4000),
  })
  .partial();
