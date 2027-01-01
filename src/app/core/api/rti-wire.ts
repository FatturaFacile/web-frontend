/**
 * Shapes of the returnable transport items API (.NET) that differ from the models of the screens, with the functions that turn one into the other.
 * Names that the API does not send (counterparty, container type, serial) are resolved by the screens, not here.
 */

import {
  RtiAgingBucket,
  RtiBillingLine,
  RtiBillingPreview,
  RtiBillingRunPayload,
  RtiCounterpartyType,
  RtiDashboard,
  RtiPortalDictionary,
  RtiResolvedTerms,
  RtiStatement,
  RtiStatementLine,
  RtiStatementSummaryRow,
} from '../models';

export interface RtiDashboardWire {
  units_by_status: Record<string, number>;
  units_total: number;
  quantity_out: number;
  overdue_quantity: number;
  counterparties: number;
  accrued_unbilled: Record<string, number>;
  draft_billings: number;
  approved_billings: number;
  pending_pickups: number;
  scheduled_pickups: number;
  top_holders: RtiDashboard['top_holders'];
}

export interface RtiTermsWire {
  free_days: number;
  daily_rate: number;
  grace_days: number;
  buyout_threshold_days: number | null;
  replacement_price: number;
  currency: string;
  source: string;
}

export interface RtiStatementWire {
  counterparty_type: RtiCounterpartyType;
  counterparty_id: string;
  counterparty_name: string;
  counterparty_email: string | null;
  as_of: string;
  lines: RtiStatementLine[];
  aging: Record<RtiAgingBucket, number>;
  total_quantity: number;
  overdue_quantity: number;
  accrued: Record<string, number>;
}

export interface RtiPreviewGroupWire {
  counterparty_type: RtiCounterpartyType;
  counterparty_id: string;
  currency: string;
  total: number;
  lines: Omit<RtiBillingLine, 'billing_id'>[];
}

export function toDashboard(wire: RtiDashboardWire): RtiDashboard {
  const byStatus = wire.units_by_status ?? {};
  const count = (...statuses: string[]): number =>
    statuses.reduce((sum, status) => sum + (byStatus[status] ?? 0), 0);

  return {
    units: {
      total: wire.units_total,
      available_clean: count('available_clean'),
      in_use_in_house: count('in_use_in_house'),
      at_customers: count('at_customer', 'at_supplier'),
      pending_sanitation: count('returned_pending_sanitation', 'in_sanitation'),
      adr_expired: count('inspection_expired'),
      quarantined: count('quarantined_incompatible'),
      maintenance: count('maintenance'),
      lost_billed: count('lost_billed'),
      by_status: byStatus,
    },
    custody: {
      quantity_out: wire.quantity_out,
      overdue_quantity: wire.overdue_quantity,
      counterparties: wire.counterparties,
    },
    demurrage: {
      accrued_unbilled: wire.accrued_unbilled ?? {},
      draft_billings: wire.draft_billings,
      approved_billings: wire.approved_billings,
    },
    pickups: { pending: wire.pending_pickups, scheduled: wire.scheduled_pickups },
    top_holders: wire.top_holders ?? [],
  };
}

export function toTerms(wire: RtiTermsWire, containerTypeId: string): RtiResolvedTerms {
  return {
    container_type_id: containerTypeId,
    free_days: wire.free_days,
    grace_period_days: wire.grace_days,
    exempt_days: wire.free_days + wire.grace_days,
    daily_demurrage_rate: wire.daily_rate,
    buyout_threshold_days: wire.buyout_threshold_days,
    replacement_unit_price: wire.replacement_price,
    currency: wire.currency,
    source: wire.source,
  };
}

/** One summary row per container type and currency, counted from the open lines of the statement. */
function summaryOf(lines: readonly RtiStatementLine[]): RtiStatementSummaryRow[] {
  const rows = new Map<string, RtiStatementSummaryRow>();
  for (const line of lines) {
    const key = `${line.container_type_id}|${line.currency}`;
    const row = rows.get(key) ?? {
      container_type_id: line.container_type_id,
      container_type_code: line.container_type_code,
      container_type_name: line.container_type_name,
      quantity: 0,
      serialized_units: 0,
      overdue_quantity: 0,
      accrued: 0,
      currency: line.currency,
    };
    rows.set(key, {
      ...row,
      quantity: row.quantity + line.quantity,
      serialized_units: row.serialized_units + (line.serial_number ? 1 : 0),
      overdue_quantity: row.overdue_quantity + (line.is_overdue ? line.quantity : 0),
      accrued: row.accrued + line.accrued,
    });
  }
  return [...rows.values()];
}

export function toStatement(wire: RtiStatementWire): RtiStatement {
  const lines = wire.lines ?? [];
  return {
    counterparty: {
      type: wire.counterparty_type,
      id: wire.counterparty_id,
      name: wire.counterparty_name,
      email: wire.counterparty_email,
    },
    as_of: wire.as_of,
    lines,
    summary: summaryOf(lines),
    aging: wire.aging,
    totals: {
      quantity: wire.total_quantity,
      overdue_quantity: wire.overdue_quantity,
      accrued: wire.accrued ?? {},
    },
  };
}

export function toBillingPreview(
  groups: readonly RtiPreviewGroupWire[],
  run: RtiBillingRunPayload,
): RtiBillingPreview {
  const totals: Record<string, number> = {};
  for (const group of groups) {
    totals[group.currency] = (totals[group.currency] ?? 0) + group.total;
  }

  return {
    period_start: run.period_start,
    period_end: run.period_end,
    groups: groups.map((group) => ({
      counterparty_type: group.counterparty_type,
      counterparty_id: group.counterparty_id,
      counterparty_name: '',
      currency: group.currency,
      total: group.total,
      lines: group.lines.map((line) => ({
        kind: line.allocation_id ? 'returned' : 'open',
        movement_id: line.movement_id ?? '',
        allocation_id: line.allocation_id,
        rti_serialized_unit_id: line.rti_serialized_unit_id,
        rti_container_type_id: line.rti_container_type_id,
        description: line.description,
        days_held: line.days_held,
        free_days_deducted: line.free_days_deducted,
        billable_days: line.billable_days,
        daily_rate: line.daily_rate,
        quantity: line.quantity,
        line_total: line.line_total,
        currency: group.currency,
      })),
    })),
    total_by_currency: totals,
  };
}

/** The public dictionary answers with the full keys (`RTI.PORTAL.TITLE`); the portal reads them without the prefix. */
export function toPortalDictionary(wire: Record<string, string>): RtiPortalDictionary {
  return Object.fromEntries(
    Object.entries(wire).map(([key, value]) => [key.replace(/^RTI\.PORTAL\./, ''), value]),
  );
}
