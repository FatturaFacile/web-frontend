import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DairyCheeseApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { ComplianceStore } from './compliance.store';
import { traceNode, translateSpy, wrap } from './dairy-cheese.testing';
import { TracePanelComponent } from './trace-panel.component';

const summary = {
  farmers: 2,
  deliveries: 3,
  tanks: 1,
  batches: 1,
  wheels: 1,
  customers: 0,
  wheels_kg: '33.600',
};

describe('TracePanelComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      trace: vi.fn(() =>
        of(
          wrap({
            root: traceNode('wheel', 'w-1', [
              traceNode('batch', 'b-1', [traceNode('farmer', 'f-1'), traceNode('farmer', 'f-2')]),
            ]),
            summary,
          }),
        ),
      ),
      recallReport: vi.fn(() =>
        of(
          wrap({
            report_id: 'rr-9',
            generated_at: '2026-11-28T10:00:00Z',
            summary,
            affected_wheels: [],
            affected_batches: [],
            customers: [{ name: 'Rossi SA', wheels: 1, kg: '33.600' }],
          }),
        ),
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        ComplianceStore,
        { provide: DairyCheeseApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy() },
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
        provideNzIcons(icons),
      ],
    });
  });

  async function render(canRecall = true) {
    const fixture = TestBed.createComponent(TracePanelComponent);
    fixture.componentRef.setInput('canRecall', canRecall);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('asks for a search before showing a lineage', async () => {
    const fixture = await render();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('DAIRY.TRACE.EMPTY');
  });

  it('traces a plaque serial and draws the lineage with one line per node', async () => {
    const fixture = await render();
    const store = TestBed.inject(ComplianceStore);

    store.setTraceInput({ traceQuery: 'GR000042' });
    await store.runTrace();
    fixture.detectChanges();

    const nodes = (fixture.nativeElement as HTMLElement).querySelectorAll('li.node');
    expect(nodes).toHaveLength(4);
    expect(nodes[0].textContent).toContain('wheel-w-1');
    expect(nodes[3].textContent).toContain('farmer-f-2');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('DAIRY.TRACE.FARMERS');
  });

  it('builds the recall report of the traced root and lists the affected customers', async () => {
    const fixture = await render();
    const store = TestBed.inject(ComplianceStore);
    store.setTraceInput({ traceQuery: 'GR000042' });
    await store.runTrace();

    await store.recallReport('antibiotics', false);
    fixture.detectChanges();

    expect(api['recallReport']).toHaveBeenCalledWith({
      type: 'wheel',
      id: 'w-1',
      reason: 'antibiotics',
      apply: false,
    });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Rossi SA');
  });

  it('shows no recall form without the regulatory ability', async () => {
    const fixture = await render(false);
    const store = TestBed.inject(ComplianceStore);
    store.setTraceInput({ traceQuery: 'GR000042' });
    await store.runTrace();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('#dairy-recall-reason')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('DAIRY.FILING.READ_ONLY');
  });
});
