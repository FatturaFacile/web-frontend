import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ANIMATION_MODULE_TYPE } from '@angular/core';
import {
  AdrDriverCertificate,
  AdrVehicleProfile,
  DangerousGoodsApiService,
  I18nService,
} from '@core';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdrEquipmentComponent } from './adr-equipment.component';
import { envelope, i18nSpy } from './dangerous-goods.testing';

const driver = (id: string, overrides: Partial<AdrDriverCertificate> = {}): AdrDriverCertificate => ({
  id,
  employee_id: null,
  driver_name: `Driver ${id}`,
  cfp_adr_number: `CFP-${id}`,
  cfp_adr_classes: ['3', '8'],
  cfp_adr_expiry_date: '2027-05-31',
  is_expired: false,
  ...overrides,
});

const vehicle = (id: string, overrides: Partial<AdrVehicleProfile> = {}): AdrVehicleProfile => ({
  id,
  fleet_vehicle_id: null,
  license_plate: `AB${id}CD`,
  has_orange_plates: true,
  has_adr_equipment_kit: false,
  adr_vehicle_certificate_expiry: '2027-01-15',
  tunnel_permit_category: '(D/E)',
  ...overrides,
});

interface EquipmentInternals {
  driver: () => Record<string, unknown> | null;
  vehicle: () => Record<string, unknown> | null;
  openDriver(value: AdrDriverCertificate | null): void;
  openVehicle(value: AdrVehicleProfile | null): void;
  patchDriver(changes: Record<string, unknown>): void;
  patchVehicle(changes: Record<string, unknown>): void;
  driverValid(): boolean;
  saveDriver(): Promise<void>;
  saveVehicle(): Promise<void>;
  removeDriver(value: AdrDriverCertificate): Promise<void>;
  removeVehicle(value: AdrVehicleProfile): Promise<void>;
}

describe('AdrEquipmentComponent', () => {
  let fixture: ComponentFixture<AdrEquipmentComponent>;
  const api = {
    listDrivers: vi.fn(),
    listVehicles: vi.fn(),
    saveDriver: vi.fn(),
    saveVehicle: vi.fn(),
    deleteDriver: vi.fn(),
    deleteVehicle: vi.fn(),
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const page = (): EquipmentInternals => fixture.componentInstance as unknown as EquipmentInternals;
  const rows = (table: string): NodeListOf<Element> =>
    root().querySelectorAll(`[data-test="${table}"] tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])`);
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.listDrivers.mockReturnValue(envelope([driver('1'), driver('2', { is_expired: true })]));
    api.listVehicles.mockReturnValue(envelope([vehicle('1')]));
    api.saveDriver.mockImplementation((payload: object, id: string | null) =>
      envelope({ ...driver(id ?? '9'), ...payload }),
    );
    api.saveVehicle.mockImplementation((payload: object, id: string | null) =>
      envelope({ ...vehicle(id ?? '9'), ...payload }),
    );
    api.deleteDriver.mockReturnValue(envelope(null));
    api.deleteVehicle.mockReturnValue(envelope(null));
    await TestBed.configureTestingModule({
      imports: [AdrEquipmentComponent],
      providers: [
        { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
        { provide: DangerousGoodsApiService, useValue: api },
        { provide: I18nService, useValue: i18nSpy() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdrEquipmentComponent);
    await settle();
  });

  it('lists the drivers with their classes and flags the expired certificates', () => {
    expect(rows('drivers-table')).toHaveLength(2);
    expect(rows('drivers-table')[0].textContent).toContain('CFP-1');
    expect(rows('drivers-table')[0].textContent).toContain('3, 8');
    expect(rows('drivers-table')[0].textContent).not.toContain('ADR.UI.expired');
    expect(rows('drivers-table')[1].textContent).toContain('ADR.UI.expired');
  });

  it('lists the vehicles with plates, kit and tunnel permit', () => {
    expect(rows('vehicles-table')).toHaveLength(1);
    expect(rows('vehicles-table')[0].textContent).toContain('AB1CD');
    expect(rows('vehicles-table')[0].textContent).toContain('(D/E)');
  });

  it('requires name, certificate number and expiry date for a driver', () => {
    page().openDriver(null);
    expect(page().driverValid()).toBe(false);

    page().patchDriver({
      driver_name: 'Anna',
      cfp_adr_number: 'CFP-9',
      cfp_adr_expiry_date: new Date('2027-01-01T00:00:00'),
    });
    expect(page().driverValid()).toBe(true);
  });

  it('saves a driver with an ISO date, closes the form and shows the new row', async () => {
    page().openDriver(null);
    page().patchDriver({
      driver_name: ' Anna ',
      cfp_adr_number: 'CFP-9',
      cfp_adr_classes: ['3'],
      cfp_adr_expiry_date: new Date('2027-01-01T00:00:00'),
    });

    await page().saveDriver();
    await settle();

    expect(api.saveDriver).toHaveBeenCalledWith(
      {
        driver_name: 'Anna',
        cfp_adr_number: 'CFP-9',
        cfp_adr_classes: ['3'],
        cfp_adr_expiry_date: '2027-01-01',
      },
      null,
    );
    expect(page().driver()).toBeNull();
    expect(rows('drivers-table')).toHaveLength(3);
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain('ADR.UI.saved');
  });

  it('does not save a driver without an expiry date', async () => {
    page().openDriver(null);

    await page().saveDriver();

    expect(api.saveDriver).not.toHaveBeenCalled();
  });

  it('saves a vehicle and keeps a missing certificate date as null', async () => {
    page().openVehicle(null);
    page().patchVehicle({ license_plate: ' ZH123 ', has_orange_plates: true });

    await page().saveVehicle();
    await settle();

    expect(api.saveVehicle).toHaveBeenCalledWith(
      expect.objectContaining({
        license_plate: 'ZH123',
        has_orange_plates: true,
        adr_vehicle_certificate_expiry: null,
      }),
      null,
    );
    expect(page().vehicle()).toBeNull();
    expect(rows('vehicles-table')).toHaveLength(2);
  });

  it('loads an existing vehicle into the form with its date', () => {
    page().openVehicle(vehicle('1'));

    expect(page().vehicle()).toMatchObject({ id: '1', license_plate: 'AB1CD' });
    expect(page().vehicle()?.['adr_vehicle_certificate_expiry']).toBeInstanceOf(Date);
  });

  it('keeps the form open and shows the refusal when the API rejects a driver', async () => {
    api.saveDriver.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'CFP expired' } })),
    );
    page().openDriver(driver('1'));

    await page().saveDriver();
    await settle();

    expect(page().driver()).not.toBeNull();
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain('CFP expired');
  });

  it('removes a driver and a vehicle', async () => {
    await page().removeDriver(driver('2'));
    await page().removeVehicle(vehicle('1'));
    await settle();

    expect(api.deleteDriver).toHaveBeenCalledWith('2');
    expect(api.deleteVehicle).toHaveBeenCalledWith('1');
    expect(rows('drivers-table')).toHaveLength(1);
    expect(rows('vehicles-table')).toHaveLength(0);
  });
});
