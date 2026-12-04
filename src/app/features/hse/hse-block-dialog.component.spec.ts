import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { HseBlockDialogComponent } from './hse-block-dialog.component';
import { ClearanceResult } from './hse.models';

const blocked: ClearanceResult = {
  is_cleared: false,
  blocking_reasons: [
    {
      code: 'certificate_expired',
      subject: 'forklift_patentino_muletto',
      expires_at: '2027-01-31',
      detail: null,
    },
    { code: 'ppe_missing', subject: 'helmet_en397', expires_at: null, detail: null },
  ],
  warnings: ['Night work prescription'],
};

describe('HseBlockDialogComponent', () => {
  const translateSpy = {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: TranslateService, useValue: translateSpy }, provideNzIcons(icons)],
    });
  });

  async function render(result: ClearanceResult | null, name = 'Anna Rossi') {
    const fixture = TestBed.createComponent(HseBlockDialogComponent);
    fixture.componentRef.setInput('result', result);
    fixture.componentRef.setInput('employeeName', name);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const body = (): HTMLElement => document.body;

  it('stays closed while nothing was checked', async () => {
    await render(null);

    expect(body().querySelector('[data-testid="block-reasons"]')).toBeNull();
    expect(body().textContent).not.toContain('HSE.BLOCK_TITLE');
  });

  it('stays closed for a cleared worker, whose prescriptions the host screen shows', async () => {
    await render({ is_cleared: true, blocking_reasons: [], warnings: ['Wear ear protection'] });

    expect(body().querySelector('[data-testid="block-reasons"]')).toBeNull();
    expect(body().textContent).not.toContain('Wear ear protection');
  });

  it('lists every blocking reason, its subject and expiry as translation keys', async () => {
    await render(blocked);
    const reasons = body().querySelector('[data-testid="block-reasons"]') as HTMLElement;
    const text = body().textContent as string;

    expect(text).toContain('HSE.BLOCK_TITLE');
    expect(body().querySelector('[data-testid="block-intro"]')?.textContent).toContain('HSE.BLOCK_INTRO');
    expect(reasons.querySelectorAll('li')).toHaveLength(2);
    expect(reasons.textContent).toContain('HSE.REASON_CERTIFICATE_EXPIRED');
    expect(reasons.textContent).toContain('HSE.CERT_FORKLIFT');
    expect(reasons.textContent).toContain('HSE.EXPIRES_ON');
    expect(reasons.textContent).toContain('HSE.REASON_PPE_MISSING');
    // A subject that is not a known certificate (a PPE product code) is shown as it is.
    expect(reasons.textContent).toContain('helmet_en397');
  });

  it('passes the name of the worker to the intro text', async () => {
    await render(blocked, 'Carla Verdi');

    expect(translateSpy.translate).toHaveBeenCalledWith('HSE.BLOCK_INTRO', { name: 'Carla Verdi' });
  });

  it('shows the warnings of the verdict next to the reasons', async () => {
    await render(blocked);

    expect(body().querySelector('[data-testid="block-warnings"]')?.textContent).toContain(
      'Night work prescription',
    );
    expect(body().textContent).toContain('HSE.BLOCK_WARNINGS');
  });

  it('omits the warnings block when the verdict has none', async () => {
    await render({ ...blocked, warnings: [] });

    expect(body().querySelector('[data-testid="block-warnings"]')).toBeNull();
  });

  it('emits closed from the close button', async () => {
    const fixture = await render(blocked);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    (body().querySelector('[data-testid="block-close"]') as HTMLButtonElement).click();

    expect(closed).toHaveBeenCalledTimes(1);
    expect(body().querySelector('[data-testid="block-close"]')?.textContent).toContain('HSE.BLOCK_CLOSE');
  });
});
