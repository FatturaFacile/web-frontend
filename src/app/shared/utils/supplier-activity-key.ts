/**
 * Dictionary key of an action of the supplier portal activity log. The API writes codes such as `DOCUMENT_SUBMITTED` or
 * `SUPPLIER_ONBOARDING:start-review`.
 */
export function supplierActivityKey(action: string): string {
  return `SUPPLIER_SELF.ACTIVITY.ACTIONS.${action.toLowerCase().replace(/[:-]/g, '_')}`;
}
