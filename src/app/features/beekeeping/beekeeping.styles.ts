/** Styles shared by the screens of the beekeeping module. Large touch targets (glove mode) use the `.big-*` classes. */
export const BEEKEEPING_STYLES = `
  .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 16px; }
  .stat { text-align: center; }
  .stat.warn { border-color: #f59e0b; }
  .stat.danger { border-color: #dc2626; }
  .stat-label { display: block; color: rgba(0, 0, 0, 0.55); font-size: 12px; }
  .stat-value { font-size: 22px; }
  .toolbar { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; margin-bottom: 16px; }
  .field { display: flex; flex-direction: column; gap: 4px; min-width: 180px; }
  .field.wide { grid-column: 1 / -1; }
  .field > span { font-size: 12px; color: rgba(0, 0, 0, 0.65); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px 16px; }
  .section { margin: 16px 0; }
  .feedback { margin-bottom: 12px; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
  .lock-badge { display: inline-flex; align-items: center; gap: 4px; }
  .queen-dot { display: inline-block; width: 14px; height: 14px; border-radius: 50%; border: 1px solid rgba(0, 0, 0, 0.35); vertical-align: middle; margin-right: 6px; }
  .big-toggle { min-height: 64px; font-size: 18px; width: 100%; }
  .big-stepper { display: flex; align-items: center; justify-content: space-between; gap: 8px; border: 1px solid #d9d9d9; border-radius: 8px; padding: 8px; }
  .big-stepper strong { font-size: 28px; min-width: 56px; text-align: center; }
  .big-stepper button { min-width: 64px; min-height: 64px; font-size: 28px; }
  .big-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
`;
