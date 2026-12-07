import type { OperatingMode } from "../types";

/** One contiguous block of the operator plan. Times are local "YYYY-MM-DDTHH:MM"; `to` is exclusive. */
export interface ScheduleBlock {
  from: string;
  to: string;
  mode: OperatingMode;
  reason_en: string;
  reason_ar: string;
}

export interface CopilotPlan {
  operating_schedule: ScheduleBlock[];
  maintenance_alert: {
    required: boolean;
    severity: "low" | "medium" | "high";
    action_en: string;
    action_ar: string;
  };
  summary_en: string;
  summary_ar: string;
}

export interface CopilotResponse {
  /** "claude" when the plan came from the model; "rules" when the fallback produced it. */
  author: "claude" | "rules";
  model: string | null;
  /** Why the fallback was used (English, short). */
  fallbackReason: string | null;
  plan: CopilotPlan;
  site: { id: string; nameEn: string; nameAr: string };
  generatedAt: string;
}
