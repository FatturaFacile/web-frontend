import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { BeTrace, TranslateService } from '@core';
import { backwardTrace, translateSpy } from './beekeeping.testing';
import { TraceTreeComponent } from './trace-tree.component';

describe('TraceTreeComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: TranslateService, useValue: translateSpy() }],
    });
  });

  async function render(trace: BeTrace | null) {
    const fixture = TestBed.createComponent(TraceTreeComponent);
    fixture.componentRef.setInput('trace', trace);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const text = (fixture: { nativeElement: unknown }) =>
    (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('shows nothing without a trace', async () => {
    expect(text(await render(null)).trim()).toBe('');
  });

  it('walks a jar lot back to the batch, the harvest, the apiary and the last treatment', async () => {
    const content = text(await render(backwardTrace));

    expect(content).toContain('HNY-2026-ACA-001-500-01');
    expect(content).toContain('HNY-2026-ACA-001');
    expect(content).toContain('MAT-9');
    expect(content).toContain('beekeeping.warning.moisture_warning');
    expect(content).toContain('A-1 Prato');
    expect(content).toContain('beekeeping.treatmentProduct.amitraz');
    expect(content).toContain('LOT-77');
    expect(content).toContain('beekeeping.trace.withdrawalRespected');
  });

  it('flags a harvest taken during a withdrawal', async () => {
    const trace = structuredClone(backwardTrace);
    trace.batch!.intakes[0].last_treatments![0].withdrawal_respected = false;

    const content = text(await render(trace));

    expect(content).toContain('beekeeping.trace.withdrawalViolated');
    expect(content).not.toContain('beekeeping.trace.withdrawalRespected');
  });

  it('follows an apiary forward to the jar lots of its batches', async () => {
    const forward: BeTrace = {
      direction: 'forward',
      apiary: { id: 'a-1', code: 'A-1', name: 'Prato' },
      batches: [
        {
          ...backwardTrace.batch!,
          jar_lots: [
            {
              id: 'j-1',
              jar_lot_code: 'HNY-2026-ACA-001-500-01',
              jarred_on: '2026-06-10',
              jar_format_g: 500,
              jars_count: 20,
              best_before: '2028-06-10',
              origin_country: 'IT',
            },
          ],
        },
      ],
    };

    const content = text(await render(forward));

    expect(content).toContain('A-1 — Prato');
    expect(content).toContain('500 g × 20');
    expect(content).toContain('2028-06-10');
  });

  it('says so when an apiary has no batch yet', async () => {
    const content = text(
      await render({
        direction: 'forward',
        apiary: { id: 'a-1', code: 'A-1', name: 'Prato' },
        batches: [],
      }),
    );

    expect(content).toContain('beekeeping.trace.noBatches');
  });

  it('lists the batches of a trace whatever its direction', async () => {
    const fixture = await render(backwardTrace);

    expect(fixture.componentInstance.batchesOf(backwardTrace)).toHaveLength(1);
    expect(fixture.componentInstance.batchesOf({ direction: 'forward', batches: [] })).toEqual([]);
  });
});
