import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QiDispositionPayload, QiNcr, TranslateService } from '@core';
import { NcrDispositionPanelComponent } from './ncr-disposition-panel.component';

const ncr = (overrides: Partial<QiNcr> = {}): QiNcr =>
  ({
    id: 'n1',
    number: 'NCR-1',
    status: 'open',
    disposition: 'pending',
    disposition_notes: null,
    concession_granted: false,
    documents: { rework_order_id: null, scrap_writeoff_id: null, supplier_return_id: null },
    ...overrides,
  }) as QiNcr;

describe('NcrDispositionPanelComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: TranslateService,
          useValue: {
            currentLanguage: signal('en'),
            setLanguage: vi.fn(),
            translate: (key: string) => key,
            instant: (key: string) => key,
          },
        },
      ],
    });
  });

  async function render(
    value: QiNcr,
    canApprove = true,
  ): Promise<ComponentFixture<NcrDispositionPanelComponent>> {
    const fixture = TestBed.createComponent(NcrDispositionPanelComponent);
    fixture.componentRef.setInput('ncr', value);
    fixture.componentRef.setInput('canApprove', canApprove);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const find = <T extends HTMLElement>(fixture: ComponentFixture<unknown>, name: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-test="${name}"]`);

  function choose(fixture: ComponentFixture<unknown>, disposition: string): void {
    const radio = find(fixture, `choice-${disposition}`)?.querySelector(
      'input',
    ) as HTMLInputElement;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('offers the four dispositions and keeps the execute button off until one is chosen', async () => {
    const fixture = await render(ncr());

    for (const disposition of ['use_as_is', 'rework', 'scrap', 'return_to_vendor']) {
      expect(find(fixture, `choice-${disposition}`), disposition).not.toBeNull();
    }
    expect(find<HTMLButtonElement>(fixture, 'execute')?.disabled).toBe(true);
  });

  it('emits a scrap disposition with its optional notes', async () => {
    const fixture = await render(ncr());
    const emitted: QiDispositionPayload[] = [];
    fixture.componentInstance.dispose.subscribe((payload) => emitted.push(payload));

    choose(fixture, 'scrap');
    expect(find<HTMLButtonElement>(fixture, 'execute')?.disabled).toBe(false);
    find<HTMLButtonElement>(fixture, 'execute')?.click();

    expect(emitted).toEqual([{ disposition: 'scrap', disposition_notes: null }]);
  });

  it('needs the notes of a concession before use as is can be executed', async () => {
    const fixture = await render(ncr());
    const emitted: QiDispositionPayload[] = [];
    fixture.componentInstance.dispose.subscribe((payload) => emitted.push(payload));

    choose(fixture, 'use_as_is');
    expect(find<HTMLButtonElement>(fixture, 'execute')?.disabled).toBe(true);

    const notes = find<HTMLTextAreaElement>(fixture, 'notes') as HTMLTextAreaElement;
    notes.value = 'Customer accepts the deviation';
    notes.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(find<HTMLButtonElement>(fixture, 'execute')?.disabled).toBe(false);
    find<HTMLButtonElement>(fixture, 'execute')?.click();
    expect(emitted).toEqual([
      { disposition: 'use_as_is', disposition_notes: 'Customer accepts the deviation' },
    ]);
  });

  it('shows the documents the ERP generated once the NCR is dispositioned, and the close button', async () => {
    const fixture = await render(
      ncr({
        status: 'dispositioned',
        disposition: 'rework',
        documents: { rework_order_id: 'po-1', scrap_writeoff_id: null, supplier_return_id: null },
      }),
    );
    let closed = 0;
    fixture.componentInstance.closeNcr.subscribe(() => closed++);

    expect(find(fixture, 'disposition-result')?.textContent).toContain('QI.V.rework');
    expect(find(fixture, 'doc-rework')?.textContent).toContain('po-1');
    expect(find(fixture, 'doc-scrap')).toBeNull();
    expect(find(fixture, 'doc-return')).toBeNull();
    expect(find(fixture, 'execute')).toBeNull();

    find<HTMLButtonElement>(fixture, 'close-ncr')?.click();
    expect(closed).toBe(1);
  });

  it('shows the scrap write-off and the purchase return documents', async () => {
    const scrap = await render(
      ncr({
        status: 'dispositioned',
        disposition: 'scrap',
        documents: { rework_order_id: null, scrap_writeoff_id: 'wo-9', supplier_return_id: null },
      }),
    );
    const returned = await render(
      ncr({
        status: 'dispositioned',
        disposition: 'return_to_vendor',
        documents: { rework_order_id: null, scrap_writeoff_id: null, supplier_return_id: 'rt-3' },
      }),
    );

    expect(find(scrap, 'doc-scrap')?.textContent).toContain('wo-9');
    expect(find(returned, 'doc-return')?.textContent).toContain('rt-3');
  });

  it('marks a granted concession and hides the sign-off buttons from users who cannot approve', async () => {
    const fixture = await render(
      ncr({ status: 'dispositioned', disposition: 'use_as_is', concession_granted: true }),
      false,
    );

    expect(find(fixture, 'concession')).not.toBeNull();
    expect(find(fixture, 'close-ncr')).toBeNull();

    const open = await render(ncr(), false);
    expect(find(open, 'execute')).toBeNull();
  });
});
