import { z } from 'zod';

export const UserPromptSubmitInputSchema = z
  .object({
    hook_event_name: z.literal('UserPromptSubmit').optional(),
    session_id: z.string().optional(),
    cwd: z.string().optional(),
    permission_mode: z.string().optional(),
    prompt: z.string(),
  })
  .passthrough();

export const StopHookInputSchema = z
  .object({
    hook_event_name: z.literal('Stop'),
    session_id: z.string().optional(),
    last_assistant_message: z.string().nullable().optional(),
    permission_mode: z.string().optional(),
    stop_hook_active: z.boolean().optional(),
  })
  .passthrough();

export type UserPromptSubmitInput = z.infer<typeof UserPromptSubmitInputSchema>;
export type StopHookInput = z.infer<typeof StopHookInputSchema>;
