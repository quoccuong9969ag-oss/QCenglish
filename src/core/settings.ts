export interface Settings { newPerDay: number; rate: number }
export const DEFAULTS: Settings = { newPerDay: 8, rate: 1 };
export type SettingsFile = Record<string, { v: number; at: number }>;
export const readSettings = (f: SettingsFile): Settings => ({
  newPerDay: f.newPerDay?.v ?? DEFAULTS.newPerDay,
  rate: f.rate?.v ?? DEFAULTS.rate,
});
