import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ANIMATION_MODULE_TYPE } from '@angular/core';
import { DangerousGoodsApiService, I18nService, ProductCatalogApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdrSimulatorComponent } from './adr-simulator.component';
import { AdrSimulatorStore } from './dangerous-goods.stores';
import { envelope, evaluation, i18nSpy } from './dangerous-goods.testing';

describe('AdrSimulatorComponent', () => {
  let fixture: ComponentFixture<AdrSimulatorComponent>;
  const api = { listDrivers: vi.fn(), listVehicles: vi.fn(), simulate: vi.fn() };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const store = (): InstanceType<typeof AdrSimulatorStore> =>
    fixture.debugElement.injector.get(AdrSimulatorStore);
  const run = (): HTMLButtonElement => root().querySelector('[data-test="run"]') as HTMLButtonElement;
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.listDrivers.mockReturnValue(envelope([]));
    api.listVehicles.mockReturnValue(envelope([]));
    api.simulate.mockReturnValue(envelope(evaluation(600)));
    await TestBed.configureTestingModule({
      imports: [AdrSimulatorComponent],
      providers: [
        { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
        { provide: DangerousGoodsApiService, useValue: api },
        { provide: ProductCatalogApiService, useValue: { listProducts: () => of({ data: [] }) } },
        { provide: I18nService, useValue: i18nSpy() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdrSimulatorComponent);
    await settle();
  });

  it('loads the drivers and the vehicles for the selectors', () => {
    expect(api.listDrivers).toHaveBeenCalledTimes(1);
    expect(api.listVehicles).toHaveBeenCalledTimes(1);
  });

  it('starts with one empty line and the run button disabled', () => {
    expect(store().lines()).toHaveLength(1);
    expect(run().disabled).toBe(true);
    expect(root().querySelector('[data-test="sim-result"]')).toBeNull();
  });

  it('adds a line', async () => {
    (root().querySelector('[data-test="add-line"]') as HTMLButtonElement).click();
    await settle();

    expect(store().lines()).toHaveLength(2);
  });

  it('enables the run once a line has a product and a quantity', async () => {
    store().updateLine(0, { product_id: 'p1', quantity: 200 });
    await settle();

    expect(run().disabled).toBe(false);
  });

  it('runs the simulation and shows the points, the exemption and the tunnel code', async () => {
    store().updateLine(0, { product_id: 'p1', quantity: 200 });
    await settle();

    run().click();
    await settle();

    expect(api.simulate).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ product_id: 'p1', quantity: 200, unit: 'PZ' }] }),
    );
    const result = root().querySelector('[data-test="sim-result"]') as HTMLElement;
    expect(result.textContent).toContain('600');
    expect(result.textContent).toContain('ADR.UI.exempt');
    expect(result.textContent).toContain('(D/E)');
  });

  it('shows full ADR and the warnings above the threshold', async () => {
    api.simulate.mockReturnValue(
      envelope(
        evaluation(1200, {
          warnings: [
            { code: 'W1', severity: 'warning', text: 'Orange plates needed', context: {} },
          ],
        }),
      ),
    );
    store().updateLine(0, { product_id: 'p1', quantity: 400 });
    await settle();

    run().click();
    await settle();

    const result = root().querySelector('[data-test="sim-result"]') as HTMLElement;
    expect(result.textContent).toContain('ADR.UI.full_adr');
    expect(result.textContent).toContain('Orange plates needed');
  });

  it('shows the refusal of the API', async () => {
    api.simulate.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'Unknown product' } })),
    );
    store().updateLine(0, { product_id: 'p1', quantity: 1 });
    await settle();

    run().click();
    await settle();

    expect(root().querySelector('[data-test="sim-error"]')?.textContent).toContain(
      'Unknown product',
    );
  });
});
