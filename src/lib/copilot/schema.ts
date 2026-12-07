/** zod validation for Claude's tool input. */
import { z } from "zod";

const time = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "expected YYYY-MM-DDTHH:MM");
const text = z.string().trim().min(1).max(600);

export const PlanSchema = z.object({
  operating_schedule: z
    .array(
      z.object({
        from: time,
        to: time,
        mode: z.enum(["full", "reduced", "standby"]),
        reason_en: text,
        reason_ar: text,
      }),
    )
    .min(1)
    .max(24),
  maintenance_alert: z.object({
    required: z.boolean(),
    severity: z.enum(["low", "medium", "high"]),
    action_en: text,
    action_ar: text,
  }),
  summary_en: text,
  summary_ar: text,
});
