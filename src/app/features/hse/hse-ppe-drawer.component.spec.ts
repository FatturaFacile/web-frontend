import { HttpErrorResponse } from '@angular/common/http';
import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@core';
import { InventoryApiService } from '../../core/api/inventory-api.service';
import { icons } from '../../icons-provider';
import { HseApiService } from './hse-api.service';
import { HsePpeDrawerComponent } from './hse-ppe-drawer.component';
import { PpeDistribution } from './hse.models';

/** The protected members the template binds to; read through a cast because the component keeps them internal. */
interface Internals {
  form: {
    patchValue(value: Record<string, unknown>): void;
    invalid: boolean;
  };
  signature: WritableSignal<string | null>;
  availableStock: WritableSignal<number | null>;
  warehouses: WritableSignal<{ id: string; name: string }[]>;
  products: WritableSignal<{ id: string; sku: string; name: string }[]>;
  submit(): void;
}

const distribution = { id: 'd-1', employee_id: 'e-1' } as PpeDistribution;
const wrap = <T>(data: T) => ({ success: true, message: '', data });

describe('HsePpeDrawerComponent', () => {
  const translateSpy = {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('de'),
  };
  const messageSpy = { success: vi.fn(), error: vi.fn() };
  let inventory: Record<string, ReturnType<typeof vi.fn>>;
  let hseApi: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    inventory = {
      getWarehouses: vi.fn(() => of(wrap([{ id: 'w-1', name: 'Main warehouse' }]))),
      getProducts: vi.fn(() =>
        of({ data: [{ id: 'p-1', sku: 'HLM-1', name: 'Helmet' }], meta: {} }),
      ),
      getStockLevels: vi.fn(() => of(wrap([{ product_id: 'p-1', available: 12 }]))),
    };
    hseApi = {
      issuePpe: vi.fn(() => of(wrap(distribution))),
      verbale: vi.fn(() => of(new Blob(['%PDF']))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: InventoryApiService, useValue: inventory },
        { provide: HseApiService, useValue: hseApi },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideNzI18n(en_US),
        provideNzDateFnsAdapter(),
        provideNzIcons(icons),
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  async function render(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(HsePpeDrawerComponent);
    fixture.componentRef.setInput('employeeId', 'e-1');
    fixture.componentRef.setInput('employeeName', 'Anna Rossi');
    for (const [name, value] of Object.entries({ open: true, ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, internals: fixture.componentInstance as unknown as Internals };
  }

  function fillForm(internals: Internals): void {
    internals.form.patchValue({ warehouseId: 'w-1', productId: 'p-1', quantity: 2 });
  }

  it('loads nothing while the drawer is closed', async () => {
    await render({ open: false });

    expect(inventory['getWarehouses']).not.toHaveBeenCalled();
    expect(inventory['getProducts']).not.toHaveBeenCalled();
  });

  it('loads the warehouses and the products and shows translation keys with the worker', async () => {
    const { internals } = await render();
    const text = document.body.textContent as string;

    expect(inventory['getWarehouses']).toHaveBeenCalledWith({ is_active: true });
    expect(inventory['getProducts']).toHaveBeenCalledWith({ per_page: 100 });
    expect(internals.warehouses()).toHaveLength(1);
    expect(internals.products()).toHaveLength(1);
    expect(text).toContain('HSE.PPE_TITLE');
    expect(text).toContain('Anna Rossi');
    expect(text).toContain('HSE.PPE_WAREHOUSE');
    expect(text).toContain('HSE.PPE_PRODUCT');
    expect(text).toContain('HSE.PPE_SIGN_HERE');
    expect(text).toContain('HSE.PPE_CONFIRM');
    expect(text).toContain('HSE.PPE_LEGAL_IT');
  });

  it('shows the legal notice of the Swiss regime', async () => {
    await render({ jurisdiction: 'CH' });

    expect(document.body.textContent).toContain('HSE.PPE_LEGAL_CH');
    expect(document.body.textContent).not.toContain('HSE.PPE_LEGAL_IT');
  });

  it('reports a failed lookup with a translated message', async () => {
    inventory['getWarehouses'].mockReturnValue(throwError(() => new Error('down')));
    inventory['getProducts'].mockReturnValue(throwError(() => new Error('down')));

    const { internals } = await render();

    expect(messageSpy.error).toHaveBeenCalledWith('HSE.LOAD_ERROR');
    expect(internals.warehouses()).toEqual([]);
    expect(internals.products()).toEqual([]);
  });

  it('shows the stock of the chosen product, zero for a product without a stock level', async () => {
    const { internals } = await render();

    fillForm(internals);
    expect(inventory['getStockLevels']).toHaveBeenCalledWith('w-1');
    expect(internals.availableStock()).toBe(12);

    internals.form.patchValue({ productId: 'p-unknown' });
    expect(internals.availableStock()).toBe(0);
  });

  it('forgets the stock when the lookup fails or the choice is cleared', async () => {
    const { internals } = await render();

    inventory['getStockLevels'].mockReturnValue(throwError(() => new Error('down')));
    fillForm(internals);
    expect(internals.availableStock()).toBeNull();

    internals.form.patchValue({ productId: '' });
    expect(internals.availableStock()).toBeNull();
  });

  it('keeps the confirmation disabled until the form is valid and the worker has signed', async () => {
    const { fixture, internals } = await render();
    const confirm = (): HTMLButtonElement =>
      document.body.querySelector('[data-testid="confirm"]') as HTMLButtonElement;

    expect(confirm().disabled).toBe(true);

    fillForm(internals);
    fixture.detectChanges();
    expect(confirm().disabled).toBe(true);

    internals.signature.set('data:image/png;base64,AAA');
    fixture.detectChanges();
    expect(confirm().disabled).toBe(false);
  });

  it('does not submit an incomplete form', async () => {
    const { internals } = await render();

    internals.submit();

    expect(hseApi['issuePpe']).not.toHaveBeenCalled();
  });

  it('records the hand-over, confirms it, opens the signed record and closes', async () => {
    const createObjectURL = vi.fn(() => 'blob:verbale');
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const { fixture, internals } = await render();
    const issued = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.issued.subscribe(issued);
    fixture.componentInstance.closed.subscribe(closed);

    fillForm(internals);
    internals.signature.set('data:image/png;base64,AAA');
    internals.submit();

    expect(hseApi['issuePpe']).toHaveBeenCalledWith({
      employee_id: 'e-1',
      product_id: 'p-1',
      warehouse_id: 'w-1',
      lot_or_serial_id: null,
      quantity: 2,
      ce_marking_standard: null,
      replacement_due_at: null,
      signature_payload: 'data:image/png;base64,AAA',
      signature_image: 'data:image/png;base64,AAA',
      locale: 'de',
    });
    expect(messageSpy.success).toHaveBeenCalledWith('HSE.PPE_DONE');
    expect(issued).toHaveBeenCalledWith(distribution);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(hseApi['verbale']).toHaveBeenCalledWith('d-1');
    expect(open).toHaveBeenCalledWith('blob:verbale', '_blank', 'noopener');
  });

  it('shows the detail of the API on a failed hand-over and a translated message otherwise', async () => {
    const { fixture, internals } = await render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fillForm(internals);
    internals.signature.set('data:image/png;base64,AAA');

    hseApi['issuePpe'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'Not enough stock' } })),
    );
    internals.submit();
    expect(messageSpy.error).toHaveBeenLastCalledWith('Not enough stock');

    hseApi['issuePpe'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: null })),
    );
    internals.submit();
    expect(messageSpy.error).toHaveBeenLastCalledWith('HSE.SAVE_ERROR');
    expect(closed).not.toHaveBeenCalled();
  });
});
