import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IntellectualPropertyApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import {
  agreement,
  pageMeta,
  statement,
  statementPreview,
  translateSpy,
  wrap,
} from './intellectual-property.testing';
import { RoyaltySimulatorComponent } from './royalty-simulator.component';
import { ROYALTY_PREVIEW_DEBOUNCE_MS } from './royalty-simulator.store';

describe('RoyaltySimulatorComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      listAgreements: vi.fn(() => of(wrap([agreement()], pageMeta))),
      listStatements: vi.fn(() =>
        of(wrap([statement(), statement({ id: 'st-2', status: 'CONFIRMED' })], pageMeta)),
      ),
      previewStatement: vi.fn(() => of(wrap(statementPreview))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: IntellectualPropertyApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => true } },
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: NzModalService, useValue: { confirm: vi.fn(), create: vi.fn() } },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(RoyaltySimulatorComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('offers the latest quarters with the current one first', async () => {
    const fixture = await render();

    expect(fixture.componentInstance.quarters).toHaveLength(12);
    expect(fixture.componentInstance.quarters[0].value).toBe(
      fixture.componentInstance.store.quarter().value,
    );
  });

  it('asks for an agreement before simulating', async () => {
    const text = ((await render()).nativeElement as HTMLElement).textContent as string;

    expect(text).toContain('intellectualProperty.royalty.pickAgreement');
    expect(api['previewStatement']).not.toHaveBeenCalled();
  });

  it('shows the aggregation, the tier breakdown, the shortfall and the net settlement once simulated', async () => {
    const fixture = await render();
    vi.useFakeTimers();
    fixture.componentInstance.store.pickAgreement('ag-1');
    await vi.advanceTimersByTimeAsync(ROYALTY_PREVIEW_DEBOUNCE_MS);
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent as string;

    expect(text).toContain('intellectualProperty.royalty.aggregation');
    expect(text).toContain('intellectualProperty.royalty.figure.returns');
    expect(text).toContain('intellectualProperty.royalty.tierBreakdown');
    expect(text).toContain('500.00');
    expect(text).toContain('1,900.00');
  });

  it('lists the statements with the actions of their status', async () => {
    const root = (await render()).nativeElement as HTMLElement;
    const text = root.textContent as string;

    expect(text).toContain('RS-2026-0001');
    expect(text).toContain('intellectualProperty.statementStatus.DRAFT');
    expect(text).toContain('intellectualProperty.action.confirm');
    expect(text).toContain('intellectualProperty.action.dispute');
  });
});
