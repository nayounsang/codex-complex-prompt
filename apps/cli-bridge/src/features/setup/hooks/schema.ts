import { z } from 'zod';

export const JsonRecordSchema = z.record(z.string(), z.unknown());

export const HooksFileSchema = JsonRecordSchema;
export const HookGroupsSchema = JsonRecordSchema;

export const HookGroupSchema = JsonRecordSchema;
export const HookGroupListSchema = z.array(z.unknown());

export const CommandHookSchema = z
  .object({
    type: z.literal('command'),
    command: z.string().optional(),
    commandWindows: z.unknown().optional(),
    statusMessage: z.unknown().optional(),
  })
  .passthrough();

export const PlannotatorHookPayloadSchema = z
  .object({
    command: z.string(),
    commandWindows: z.unknown().optional(),
    statusMessage: z.unknown().optional(),
  })
  .passthrough();

export type JsonRecord = z.infer<typeof JsonRecordSchema>;
export type CommandHook = z.infer<typeof CommandHookSchema>;
export type PlannotatorHookPayload = z.infer<typeof PlannotatorHookPayloadSchema>;
