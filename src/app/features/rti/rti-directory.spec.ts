import { TestBed } from '@angular/core/testing';
import {
  CrmApiService,
  RtiApiService,
  RtiBalance,
  RtiContainerType,
  RtiMovement,
  RtiUnit,
} from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RtiDirectory } from './rti-directory';

const type = {
  id: 't1',
  code: 'IBC',
  name: 'IBC tank',
  currency: 'CHF',
  requires_periodic_inspection: true,
} as RtiContainerType;

describe('RtiDirectory', () => {
  const api = { listTypes: vi.fn(), getUnit: vi.fn() };
  const crm = { getContactById: vi.fn() };
  let directory: RtiDirectory;

  beforeEach(() => {
    vi.resetAllMocks();
    api.listTypes.mockReturnValue(of({ data: [type] }));
    api.getUnit.mockReturnValue(of({ data: { id: 'u1', serial_number: 'IBC-000001' } }));
    crm.getContactById.mockReturnValue(of({ data: { id: 'c1', company_name: 'Acme SA' } }));
    TestBed.configureTestingModule({
      providers: [
        RtiDirectory,
        { provide: RtiApiService, useValue: api },
        { provide: CrmApiService, useValue: crm },
      ],
    });
    directory = TestBed.inject(RtiDirectory);
  });

  it('resolves the names of a movement and asks each counterparty once', async () => {
    const row = {
      id: 'm1',
      rti_container_type_id: 't1',
      rti_serialized_unit_id: 'u1',
      counterparty_id: 'c1',
    } as RtiMovement;

    const [first] = await directory.movements([row, row]);
    await directory.movements([row]);

    expect(first.container_type_code).toBe('IBC');
    expect(first.serial_number).toBe('IBC-000001');
    expect(first.counterparty_name).toContain('Acme');
    expect(crm.getContactById).toHaveBeenCalledTimes(1);
    expect(api.getUnit).toHaveBeenCalledTimes(1);
  });

  it('marks a unit without a valid inspection as expired', async () => {
    const units = await directory.units([
      { id: 'u1', rti_container_type_id: 't1', next_inspection_due_at: null } as RtiUnit,
      { id: 'u2', rti_container_type_id: 't1', next_inspection_due_at: '2999-01-01' } as RtiUnit,
    ]);

    expect(units.map((unit) => unit.inspection_expired)).toEqual([true, false]);
    expect(units[0].type?.code).toBe('IBC');
  });

  it('keeps the row when a lookup fails', async () => {
    crm.getContactById.mockReturnValue(throwError(() => new Error('offline')));

    const [balance] = await directory.balances([
      { id: 'b1', counterparty_id: 'c1', rti_container_type_id: 't1' } as RtiBalance,
    ]);

    expect(balance.counterparty_name).toBeNull();
    expect(balance.currency).toBe('CHF');
  });

  it('asks nothing for an empty list', async () => {
    expect(await directory.billings([])).toEqual([]);
    expect(await directory.units([])).toEqual([]);
    expect(api.listTypes).not.toHaveBeenCalled();
  });
});
