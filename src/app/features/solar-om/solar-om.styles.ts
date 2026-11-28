/** Styles shared by the screens of the solar O&M module. */
export const SOLAR_OM_STYLES = `
  .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 16px; }
  .stat.warn { border-color: #f59e0b; }
  .stat.danger { border-color: #dc2626; }
  .toolbar { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; margin-bottom: 16px; }
  .field { display: flex; flex-direction: column; gap: 4px; min-width: 180px; }
  .field > span { font-size: 12px; color: rgba(0, 0, 0, 0.65); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px 16px; }
  .section { margin: 16px 0; }
  .feedback { margin-bottom: 12px; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .charts { display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 16px; }
  .legend { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
  .legend-item { display: inline-flex; align-items: center; gap: 6px; }
  .swatch { display: inline-block; width: 14px; height: 14px; border-radius: 3px; border: 1px solid rgba(0, 0, 0, 0.25); }
  .table-block { margin-bottom: 16px; }
  .table-title { font-weight: 600; margin: 8px 0 4px; }
  .module-row { display: flex; gap: 3px; margin-bottom: 3px; }
  .module { width: 22px; height: 30px; border-radius: 3px; border: 1px solid rgba(0, 0, 0, 0.3); padding: 0; cursor: default; }
  .module.clickable { cursor: pointer; outline: 2px solid transparent; }
  .module.clickable:hover, .module.clickable:focus-visible { outline-color: #1677ff; }
  .images { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .images figure { margin: 0; }
  .images img { width: 100%; border-radius: 4px; background: #f0f0f0; min-height: 120px; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
`;
