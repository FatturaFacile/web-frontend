import { TeleworkLevel, TeleworkThresholds } from './frontier-cross-border.model';

/** Thresholds of the IT-CH teleworking agreement, used when the API does not send its own. */
export const DEFAULT_TELEWORK_THRESHOLDS: TeleworkThresholds = { warning: 20, critical: 23, breach: 25 };

/** Level of a teleworking ratio: ok below the warning threshold, then warning, critical and breach (>= 25.0%). */
export function teleworkLevel(ratio: number, thresholds: TeleworkThresholds = DEFAULT_TELEWORK_THRESHOLDS): TeleworkLevel {
  if (ratio >= thresholds.breach) {
    return 'breach';
  }
  if (ratio >= thresholds.critical) {
    return 'critical';
  }
  if (ratio >= thresholds.warning) {
    return 'warning';
  }
  return 'ok';
}

const LEVEL_COLORS: Record<TeleworkLevel, string> = {
  ok: '#52c41a',
  warning: '#faad14',
  critical: '#fa8c16',
  breach: '#f5222d',
};

/** Colour of the progress bar of a level. */
export function teleworkLevelColor(level: TeleworkLevel): string {
  return LEVEL_COLORS[level];
}

/** NG-ZORRO tag colour of a level. */
export function teleworkLevelTagColor(level: TeleworkLevel): string {
  return { ok: 'success', warning: 'gold', critical: 'orange', breach: 'error' }[level];
}
