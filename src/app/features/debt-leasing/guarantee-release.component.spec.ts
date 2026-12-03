import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DebtLeasingApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { envelope, guarantee, i18nStub } from './debt-leasing.fixtures';
import { GuaranteeReleaseComponent, GuaranteeTransition } from './guarantee-release.component';
import { GuaranteesStore } from './guarantees.store';

describe('GuaranteeReleaseComponent', () => {
  const api = {
    releaseGuarantee: vi.fn(),
    callGuarantee: vi.fn(),
    listGuarantees: vi.fn(),
    listFacilities: vi.fn(),
    listAlerts: vi.fn(),
    getCommissionForecast: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };

  const overlay = (selector: string) => document.body.querySelector<HTMLElement>(selector);

  async function render(
    mode: GuaranteeTransition,
  ): Promise<ComponentFixture<GuaranteeReleaseComponent>> {
    const fixture = TestBed.createComponent(GuaranteeReleaseComponent);
    fixture.componentRef.setInput('mode', mode);
    fixture.componentRef.setInput('guarantee', guarantee);
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    Object.values(api).forEach((mock) => mock.mockReset());
    api.listGuarantees.mockReturnValue(of(envelope([guarantee], { total: 1 })));
    api.listFacilities.mockReturnValue(of(envelope([])));
    api.listAlerts.mockReturnValue(of(envelope([])));
    api.getCommissionForecast.mockReturnValue(
      of(envelope({ total: '0.00', by_month: {}, items: [] })),
    );
    TestBed.configureTestingModule({
      providers: [
        GuaranteesStore,
        provideNzIcons(icons),
        { provide: DebtLeasingApiService, useValue: api },
        { provide: TranslateService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: message },
      ],
    });
  });

  it('shows the guarantee, its expiry and the renewal notice deadline', async () => {
    await render('release');

    expect(overlay('[data-test="release-summary"]')?.textContent).toContain('GAR-1');
    expect(overlay('[data-test="release-summary"]')?.textContent).toContain('50,000.00');
    expect(overlay('[data-test="renewal-deadline"]')?.textContent).toContain(
      'debtLeasing.release.renewalDeadline',
    );
  });

  it('releases the guarantee: the deed went back and the commissions stop', async () => {
    api.releaseGuarantee.mockReturnValue(
      of(envelope({ ...guarantee, status: 'released_returned' })),
    );
    const fixture = await render('release');
    const done = vi.fn();
    fixture.componentInstance.done.subscribe(done);

    overlay('[data-test="confirm-transition"]')?.click();
    await fixture.whenStable();

    expect(api.releaseGuarantee).toHaveBeenCalledWith(guarantee.id, {
      event_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      called_amount: null,
      notes: null,
    });
    expect(api.callGuarantee).not.toHaveBeenCalled();
    expect(message.success).toHaveBeenCalledWith('debtLeasing.message.guaranteeReleased');
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('calls the guarantee for the amount of the beneficiary, starting from the guaranteed amount', async () => {
    api.callGuarantee.mockReturnValue(of(envelope({ ...guarantee, status: 'called_escussed' })));
    const fixture = await render('call');

    expect((overlay('#dl-r-amount') as HTMLInputElement).value).toBe('50000.00');

    const amount = overlay('#dl-r-amount') as HTMLInputElement;
    amount.value = '20000';
    amount.dispatchEvent(new Event('input'));
    overlay('[data-test="confirm-transition"]')?.click();
    await fixture.whenStable();

    expect(api.callGuarantee).toHaveBeenCalledWith(
      guarantee.id,
      expect.objectContaining({ called_amount: '20000' }),
    );
    expect(message.success).toHaveBeenCalledWith('debtLeasing.message.guaranteeCalled');
  });

  it('keeps the modal open and shows the refusal when the called amount is too high', async () => {
    api.callGuarantee.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'called_amount_exceeds_guarantee' },
          }),
      ),
    );
    const fixture = await render('call');
    const done = vi.fn();
    fixture.componentInstance.done.subscribe(done);

    overlay('[data-test="confirm-transition"]')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(done).not.toHaveBeenCalled();
    expect(overlay('[data-test="outcome-alert"]')).not.toBeNull();
    expect(message.success).not.toHaveBeenCalled();
  });

  it('closes without writing when the user cancels', async () => {
    const fixture = await render('release');
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    overlay('[data-test="cancel"]')?.click();

    expect(closed).toHaveBeenCalledTimes(1);
    expect(api.releaseGuarantee).not.toHaveBeenCalled();
  });
});
