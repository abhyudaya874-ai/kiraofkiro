import { LEVEL_INFO, type Level } from "@/lib/computer/models";

/** The effort pill's names (Misa, Near, L, Light), so captions say the same thing the pill does. */
export const MODEL_LEVEL_NAMES: Record<Level, string> = Object.fromEntries(Object.entries(LEVEL_INFO).map(([k, v]) => [k, v.label])) as Record<Level, string>;
