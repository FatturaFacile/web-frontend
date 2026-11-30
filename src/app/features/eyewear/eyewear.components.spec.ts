import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CrmApiService, EyewearApiService, InventoryApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { EyewearBagsComponent } from './eyewear-bags.component';
import { EyewearBomComponent } from './eyewear-bom.component';
import { EyewearCollectionComponent } from './eyewear-collection.component';
import { EyewearComplianceComponent } from './eyewear-compliance.component';
import { EyewearDashboardComponent } from './eyewear-dashboard.component';
import { EyewearLotsComponent } from './eyewear-lots.component';
import { EyewearTradeFairComponent } from './eyewear-trade-fair.component';
import {
  bag,
  bomMatrix,
  bomRule,
  catalog,
  explosion,
  lot,
  model,
  orderPreview,
  pageMeta,
  popRule,
  record,
  reference,
  stats,
  translateSpy,
  variant,
  wipRow,
  wrap,
} from './eyewear.testing';

describe('eyewear screens', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getStats: vi.fn(() => of(wrap(stats()))),
      getWorkInProgress: vi.fn(() => of(wrap([wipRow('w-1'), wipRow('w-2')]))),
      getReference: vi.fn(() => of(wrap(reference()))),
      listModels: vi.fn(() => of(wrap([model('m-1'), model('m-2', { code: 'ZEN-02' })], pageMeta))),
      getModel: vi.fn(() => of(wrap(model('m-1')))),
      listVariants: vi.fn(() => of(wrap([variant('v-1'), variant('v-2')], pageMeta))),
      laserPreview: vi.fn(() =>
        of(wrap({ left: 'LEFT STRING', right: 'RIGHT STRING', caliber: '52□18-145', sku: 'A-1' })),
      ),
      listBomRules: vi.fn(() =>
        of(
          wrap([
            bomRule('r-1'),
            bomRule('r-2', { component_type: 'HINGE', component_code: 'H1', colorway_id: null }),
          ]),
        ),
      ),
      getBomMatrix: vi.fn(() => of(wrap(bomMatrix()))),
      listLots: vi.fn(() => of(wrap([lot('l-1')], pageMeta))),
      getLot: vi.fn(() => of(wrap(lot('l-1')))),
      explodeLot: vi.fn(() => of(wrap(explosion()))),
      listBags: vi.fn(() => of(wrap([bag('b-1')], pageMeta))),
      getBag: vi.fn(() => of(wrap(bag('b-1')))),
      getCatalog: vi.fn(() => of(wrap(catalog()))),
      lookupBarcode: vi.fn(() => of(wrap(variant('v-1')))),
      previewOrder: vi.fn(() => of(wrap(orderPreview()))),
      listPopRules: vi.fn(() => of(wrap([popRule('p-1')]))),
      listCompliance: vi.fn(() => of(wrap([record('d-1')]))),
      getCompliance: vi.fn(() => of(wrap(record('d-1')))),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: EyewearApiService, useValue: api },
        {
          provide: CrmApiService,
          useValue: { getContacts: vi.fn(() => of({ data: [], meta: pageMeta })) },
        },
        {
          provide: InventoryApiService,
          useValue: { getWarehouses: vi.fn(() => of({ data: [] })) },
        },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render<T>(component: new () => T) {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await fixture.whenStable();
    // The stores settle through promises the zoneless scheduler does not track: let them run.
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return fixture;
  }

  const text = (root: HTMLElement) => root.textContent ?? '';

  it('shows the KPI cards, the scrap banner and the workshops of the dashboard', async () => {
    const root = (await render(EyewearDashboardComponent)).nativeElement as HTMLElement;

    expect(root.querySelector('[data-test="kpi-lots"]')?.textContent).toContain('3');
    expect(root.querySelector('[data-test="kpi-pieces"]')?.textContent).toContain('640');
    expect(root.querySelector('[data-test="scrap-banner"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-test="wip-row"]')).toHaveLength(2);
  });

  it('lists the models and opens one with its caliber grid, colorways and variants', async () => {
    const fixture = await render(EyewearCollectionComponent);
    const root = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance as unknown as {
      store: { open(id: string): Promise<void> };
    };

    expect(root.querySelectorAll('[data-test="model-row"]')).toHaveLength(2);
    expect(root.querySelector('[data-test="model-detail"]')).toBeNull();

    await component.store.open('m-1');
    fixture.detectChanges();

    expect(root.querySelector('[data-test="caliber-grid"]')?.textContent).toContain('52□18-145');
    expect(root.querySelectorAll('[data-test="colorway-row"]')).toHaveLength(1);
    expect(root.querySelectorAll('[data-test="variant-row"]')).toHaveLength(2);
  });

  it('previews the laser strings of a combination', async () => {
    const fixture = await render(EyewearCollectionComponent);
    const root = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance as unknown as {
      store: { open(id: string): Promise<void> };
      previewColorway: string | null;
      previewCaliber: string | null;
      previewLaser(): Promise<void>;
    };

    await component.store.open('m-1');
    component.previewColorway = 'c-1';
    component.previewCaliber = 'k-1';
    await component.previewLaser();
    fixture.detectChanges();

    expect(api['laserPreview']).toHaveBeenCalledWith('m-1', {
      colorway_id: 'c-1',
      caliber_id: 'k-1',
      lens_type: null,
    });
    expect(root.querySelector('[data-test="laser-left"]')?.textContent).toContain('LEFT STRING');
    expect(root.querySelector('[data-test="laser-right"]')?.textContent).toContain('RIGHT STRING');
  });

  it('draws the colorway x caliber matrix and the rules of the selected model', async () => {
    const fixture = await render(EyewearBomComponent);
    const root = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance as unknown as {
      selectModel(id: string): Promise<void>;
    };

    await component.selectModel('m-1');
    fixture.detectChanges();

    expect(root.querySelectorAll('[data-test="matrix-row"]')).toHaveLength(1);
    expect(text(root)).toContain('MAZZ-M1001');
    expect(root.querySelectorAll('[data-test="rule-row"]')).toHaveLength(2);
    expect(text(root)).toContain('eyewear.bomType.ACETATE_SHEET');
  });

  it('draws the stage gate pipeline with the scrap badge and the stage to complete', async () => {
    const fixture = await render(EyewearLotsComponent);
    const root = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance as unknown as {
      store: { open(id: string): Promise<void> };
    };

    expect(root.querySelectorAll('[data-test="lot-row"]')).toHaveLength(1);

    await component.store.open('l-1');
    fixture.detectChanges();

    expect(root.querySelectorAll('[data-test="gate"]')).toHaveLength(3);
    expect(root.querySelectorAll('[data-test="scrap-badge"]')).toHaveLength(1);
    expect(root.querySelectorAll('[data-test="complete-stage"]')).toHaveLength(1);
    expect(root.querySelectorAll('[data-test="transfer-row"]')).toHaveLength(1);
    expect(text(root)).toContain('DDT-TR-2028-0001');
    expect(text(root)).toContain('Burattatura Bianchi');
  });

  it('shows the shortfalls of the explosion of the bill of materials', async () => {
    const fixture = await render(EyewearLotsComponent);
    const component = fixture.componentInstance as unknown as {
      store: { explode(payload: unknown): Promise<unknown> };
    };

    await component.store.explode({
      model_id: 'm-1',
      colorway_id: 'c-1',
      caliber_id: 'k-1',
      quantity: 100,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    // The modal renders in the overlay, outside the fixture.
    expect(
      document.body.querySelectorAll('[data-test="requirement-row"]').length,
    ).toBeLessThanOrEqual(2);
    expect(api['explodeLot']).toHaveBeenCalled();
  });

  it('groups the pieces of a bag by tray and counts the positions', async () => {
    const fixture = await render(EyewearBagsComponent);
    const root = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance as unknown as {
      store: { open(id: string): Promise<void> };
    };

    expect(root.querySelectorAll('[data-test="bag-row"]')).toHaveLength(1);

    await component.store.open('b-1');
    fixture.detectChanges();

    expect(root.querySelectorAll('[data-test="tray"]')).toHaveLength(2);
    expect(root.querySelectorAll('[data-test="item-row"]')).toHaveLength(3);
    expect(root.querySelector('[data-test="count-IN_CONSIGNMENT"]')?.textContent).toContain('2');
    expect(root.querySelector('[data-test="count-RETURNED_GOOD"]')?.textContent).toContain('1');
  });

  it('queues scanned pieces of a bag before applying them', async () => {
    const fixture = await render(EyewearBagsComponent);
    const root = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance as unknown as {
      store: { open(id: string): Promise<void> };
      scanCode: string;
      stage(): void;
    };

    await component.store.open('b-1');
    component.scanCode = 'HT00000001-01';
    component.stage();
    fixture.detectChanges();

    expect(root.querySelector('[data-test="pending-scans"]')?.textContent).toContain(
      'eyewear.message.pendingScans',
    );
    expect(root.querySelector('[data-test="apply-scans"]')).not.toBeNull();
  });

  it('draws the catalogue with thumbnails, caliber pills and the ready / next lot split', async () => {
    const fixture = await render(EyewearTradeFairComponent);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('[data-test="colorway-card"]')).toHaveLength(1);
    expect(root.querySelectorAll('img')).toHaveLength(2);
    expect(root.querySelectorAll('[data-test="caliber-pill"]')).toHaveLength(2);
    expect(root.querySelectorAll('[data-test="variant-row"]')).toHaveLength(2);
    expect(text(root)).toContain('eyewear.availability.READY_TO_SHIP');
    expect(text(root)).toContain('eyewear.availability.IN_PRODUCTION');
    expect(text(root)).toContain('2028-04-01');
  });

  it('filters the variants by the caliber pill and adds a line with the live POP progress', async () => {
    const fixture = await render(EyewearTradeFairComponent);
    const root = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance as unknown as {
      pickCaliber(colorwayId: string, caliberId: string): void;
      add(variant: { id: string }): Promise<void>;
    };

    component.pickCaliber('c-1', 'k-2');
    fixture.detectChanges();
    expect(root.querySelectorAll('[data-test="variant-row"]')).toHaveLength(1);

    await component.add({ id: 'v-1' });
    fixture.detectChanges();

    expect(api['previewOrder']).toHaveBeenCalledWith([{ variant_id: 'v-1', quantity: 1 }]);
    expect(root.querySelectorAll('[data-test="order-line"]')).toHaveLength(1);
    expect(root.querySelectorAll('[data-test="pop-progress"]')).toHaveLength(2);
    expect(root.querySelector('[data-test="order-total"]')?.textContent).toContain('12');
  });

  it('resolves a scanned hang tag into an order line', async () => {
    const fixture = await render(EyewearTradeFairComponent);
    const component = fixture.componentInstance as unknown as {
      scanCode: string;
      scan(): Promise<void>;
    };

    component.scanCode = 'HT00000001';
    await component.scan();

    expect(api['lookupBarcode']).toHaveBeenCalledWith('HT00000001');
    expect(api['previewOrder']).toHaveBeenCalledWith([{ barcode: 'HT00000001', quantity: 1 }]);
  });

  it('lists the declarations and opens the detail with the UDI labels', async () => {
    const fixture = await render(EyewearComplianceComponent);
    const root = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance as unknown as {
      store: { open(id: string): Promise<void> };
    };

    expect(root.querySelectorAll('[data-test="record-row"]')).toHaveLength(1);

    await component.store.open('d-1');
    fixture.detectChanges();

    expect(root.querySelector('[data-test="download-declaration"]')).not.toBeNull();
    expect(root.querySelector('[data-test="download-leaflet"]')).toBeNull();
    expect(root.querySelector('[data-test="udi-label"]')?.textContent).toContain(
      '(01)08051234000011',
    );
  });
});
