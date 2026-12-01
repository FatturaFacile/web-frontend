import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { I18nService, PagoPaEbillApiService, PermissionsService } from '@core';
import { PagoPaCockpitComponent } from './pagopa-cockpit.component';
import { board, config, flow, translateSpy, wrap } from './pagopa-ebill.testing';

describe('PagoPaCockpitComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<PagoPaCockpitComponent>;

  const root = () => fixture.nativeElement as HTMLElement;
  const query = (selector: string) => root().querySelector(selector);
  const queryAll = (selector: string) => Array.from(root().querySelectorAll(selector));

  async function render(data = board(), canWrite = true): Promise<void> {
    api['getBoard'].mockReturnValue(wrap(data));
    if (!canWrite) {
      TestBed.overrideProvider(PermissionsService, {
        useValue: { canRead: () => true, canWrite: () => false },
      });
    }
    fixture = TestBed.createComponent(PagoPaCockpitComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      listConfigs: vi.fn().mockReturnValue(wrap([config()])),
      getBoard: vi.fn(),
      reconcileFlow: vi.fn().mockReturnValue(wrap(flow())),
      reconcileManually: vi.fn().mockReturnValue(wrap(flow())),
      cancelDebtPosition: vi.fn().mockReturnValue(wrap({})),
      notifyAppIo: vi.fn().mockReturnValue(wrap({})),
    };
    TestBed.configureTestingModule({
      imports: [PagoPaCockpitComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: PagoPaEbillApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
        { provide: PermissionsService, useValue: { canRead: () => true, canWrite: () => true } },
      ],
    });
  });

  it('draws the three columns of the board', async () => {
    await render();

    expect(query('[data-test="col-notices"]')).not.toBeNull();
    expect(query('[data-test="col-receipts"]')).not.toBeNull();
    expect(query('[data-test="col-credits"]')).not.toBeNull();
    expect(queryAll('[data-test="notice"]')).toHaveLength(1);
    expect(queryAll('[data-test="receipt"]')).toHaveLength(1);
    expect(queryAll('[data-test="flow"]')).toHaveLength(1);
    expect(queryAll('[data-test="credit"]')).toHaveLength(1);
  });

  it('loads the board for the first active creditor', async () => {
    await render();
    expect(api['getBoard']).toHaveBeenCalledWith({ config_id: 'cfg-1' });
  });

  it('shows the notice number in groups and the CBILL code', async () => {
    await render();
    const notice = query('[data-test="notice"]')?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(notice).toContain('3020 1234 5678 9012 34');
    expect(notice).toContain('CBILL A1B2C');
    expect(notice).toContain('PAGOPA.COCKPIT.appIoNone');
  });

  it('gives the green check to a fully reconciled notice only', async () => {
    await render();
    expect(query('[data-test="auto-check"]')).toBeNull();

    await render(
      board({
        links: [
          { debt_position_id: 'dp-1', receipt_id: 'rt-1', flow_id: 'fl-1', credit_id: 'cr-1', state: 'reconciled' },
        ],
      }),
    );
    expect(query('[data-test="auto-check"]')).not.toBeNull();
    expect(query('[data-test="notice"]')?.className).toContain('is-reconciled');
  });

  it('flags a flow in discrepancy with its amount', async () => {
    await render(
      board({ flows: [flow({ reconciliation_status: 'discrepancy', discrepancy_cents: -150 })] }),
    );
    expect(query('[data-test="discrepancy"]')).not.toBeNull();
    expect(query('[data-test="flow"]')?.className).toContain('is-discrepancy');
  });

  it('reconciles a flow that was imported', async () => {
    await render();
    (query('[data-test="reconcile-flow"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(api['reconcileFlow']).toHaveBeenCalledWith('fl-1');
  });

  it('links the selected flow to a credit by hand', async () => {
    await render();
    expect(query('[data-test="link-credit"]')).toBeNull();

    (query('[data-test="select-flow"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (query('[data-test="link-credit"]') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(api['reconcileManually']).toHaveBeenCalledWith({
      fdr_flow_id: 'fl-1',
      bank_statement_line_id: 'cr-1',
    });
  });

  it('hides the write actions from a reader', async () => {
    await render(board(), false);
    expect(query('[data-test="issue"]')).toBeNull();
    expect(query('[data-test="import-fdr"]')).toBeNull();
    expect(query('[data-test="reconcile-flow"]')).toBeNull();
    expect(query('[data-test="cancel"]')).toBeNull();
    expect(query('[data-test="preview"]')).not.toBeNull();
  });

  it('shows the reconciled share in the summary', async () => {
    await render(
      board({ summary: { open: 0, partial: 0, discrepancy: 0, reconciled: 1, total_cents: 200, reconciled_cents: 100 } }),
    );
    expect(query('[data-test="summary"]')?.textContent).toContain('PAGOPA.V.RECON_STATE.reconciled');
  });
});
