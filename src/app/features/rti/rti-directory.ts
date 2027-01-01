import { inject, Service } from '@angular/core';
import {
  contactDisplayName,
  CrmApiService,
  RtiApiService,
  RtiBalance,
  RtiBilling,
  RtiBillingPreview,
  RtiContainerType,
  RtiDepositBalance,
  RtiDepositEntry,
  RtiMovement,
  RtiRule,
  RtiUnit,
} from '@core';
import { firstValueFrom } from 'rxjs';
import { isoDate } from './rti.util';

/**
 * Names behind the identifiers of the API: the returnable items endpoints answer with the ids of the counterparties, of the container types and of the
 * units, so the screens resolve them here. A lookup that fails leaves the name empty and never fails the screen.
 */
@Service()
export class RtiDirectory {
  private readonly api = inject(RtiApiService);
  private readonly crm = inject(CrmApiService);

  private readonly contactNames = new Map<string, string>();
  private readonly serials = new Map<string, string>();

  /** Rules with the code and name of their container type and the name of their counterparty. */
  async rules(rows: RtiRule[]): Promise<RtiRule[]> {
    if (rows.length === 0) {
      return rows;
    }
    const [types, names] = await Promise.all([
      this.types(),
      this.names(rows.map((row) => row.counterparty_id)),
    ]);
    return rows.map((row) => {
      const type = types.get(row.rti_container_type_id ?? '');
      return {
        ...row,
        container_type_code: type?.code ?? null,
        container_type_name: type?.name ?? null,
        counterparty_name: names.get(row.counterparty_id ?? '') ?? null,
      };
    });
  }

  /** Units with their container type and whether the periodic inspection is overdue. */
  async units(rows: RtiUnit[]): Promise<RtiUnit[]> {
    if (rows.length === 0) {
      return rows;
    }
    const types = await this.types();
    const today = isoDate(new Date());
    return rows.map((row) => {
      const type = types.get(row.rti_container_type_id) ?? null;
      const due = row.next_inspection_due_at;
      const overdue = !!type?.requires_periodic_inspection && (!due || due.slice(0, 10) < today);
      return { ...row, type, inspection_expired: row.status === 'inspection_expired' || overdue };
    });
  }

  async movements(rows: RtiMovement[]): Promise<RtiMovement[]> {
    if (rows.length === 0) {
      return rows;
    }
    const [types, names] = await Promise.all([
      this.types(),
      this.names(rows.map((row) => row.counterparty_id)),
      this.loadSerials(rows.map((row) => row.rti_serialized_unit_id)),
    ]);
    return rows.map((row) => {
      const type = types.get(row.rti_container_type_id);
      return {
        ...row,
        container_type_code: type?.code ?? null,
        container_type_name: type?.name ?? null,
        counterparty_name: names.get(row.counterparty_id ?? '') ?? null,
        serial_number: this.serials.get(row.rti_serialized_unit_id ?? '') ?? null,
      };
    });
  }

  async balances(rows: RtiBalance[]): Promise<RtiBalance[]> {
    if (rows.length === 0) {
      return rows;
    }
    const [types, names] = await Promise.all([
      this.types(),
      this.names(rows.map((row) => row.counterparty_id)),
    ]);
    return rows.map((row) => {
      const type = types.get(row.rti_container_type_id);
      return {
        ...row,
        counterparty_name: names.get(row.counterparty_id) ?? null,
        container_type_code: type?.code ?? null,
        container_type_name: type?.name ?? null,
        currency: type?.currency ?? null,
      };
    });
  }

  async depositEntries(rows: RtiDepositEntry[]): Promise<RtiDepositEntry[]> {
    if (rows.length === 0) {
      return rows;
    }
    const [types, names] = await Promise.all([
      this.types(),
      this.names(rows.map((row) => row.counterparty_id)),
    ]);
    return rows.map((row) => {
      const type = types.get(row.rti_container_type_id);
      return {
        ...row,
        counterparty_name: names.get(row.counterparty_id) ?? null,
        container_type: type ? { id: type.id, code: type.code, name: type.name } : undefined,
      };
    });
  }

  async depositBalances(rows: RtiDepositBalance[]): Promise<RtiDepositBalance[]> {
    if (rows.length === 0) {
      return rows;
    }
    const [types, names] = await Promise.all([
      this.types(),
      this.names(rows.map((row) => row.counterparty_id)),
    ]);
    return rows.map((row) => {
      const type = types.get(row.rti_container_type_id);
      return {
        ...row,
        counterparty_name: names.get(row.counterparty_id) ?? '',
        container_type_code: type?.code ?? '',
        container_type_name: type?.name ?? '',
      };
    });
  }

  async billings(rows: RtiBilling[]): Promise<RtiBilling[]> {
    if (rows.length === 0) {
      return rows;
    }
    const names = await this.names(rows.map((row) => row.counterparty_id));
    return rows.map((row) => ({
      ...row,
      counterparty_name: names.get(row.counterparty_id) ?? null,
    }));
  }

  async preview(preview: RtiBillingPreview): Promise<RtiBillingPreview> {
    const names = await this.names(preview.groups.map((group) => group.counterparty_id));
    return {
      ...preview,
      groups: preview.groups.map((group) => ({
        ...group,
        counterparty_name: names.get(group.counterparty_id) ?? '',
      })),
    };
  }

  private async types(): Promise<Map<string, RtiContainerType>> {
    try {
      const page = await firstValueFrom(this.api.listTypes({ per_page: 200 }));
      return new Map(page.data.map((type) => [type.id, type]));
    } catch {
      return new Map();
    }
  }

  private async names(ids: readonly (string | null)[]): Promise<Map<string, string>> {
    await this.fill(this.contactNames, ids, async (id) =>
      contactDisplayName((await firstValueFrom(this.crm.getContactById(id))).data),
    );
    return this.contactNames;
  }

  private async loadSerials(ids: readonly (string | null)[]): Promise<void> {
    await this.fill(
      this.serials,
      ids,
      async (id) => (await firstValueFrom(this.api.getUnit(id))).data.serial_number,
    );
  }

  private async fill(
    cache: Map<string, string>,
    ids: readonly (string | null)[],
    read: (id: string) => Promise<string>,
  ): Promise<void> {
    const missing = [...new Set(ids.filter((id): id is string => !!id && !cache.has(id)))];
    await Promise.all(
      missing.map(async (id) => {
        try {
          cache.set(id, await read(id));
        } catch {
          // The row is shown without the name.
        }
      }),
    );
  }
}
