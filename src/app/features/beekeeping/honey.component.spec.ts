import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BeekeepingApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { apiary, backwardTrace, batch, lookups, translateSpy, wrap } from './beekeeping.testing';
import { HoneyComponent } from './honey.component';

const messageSpy = { success: vi.fn(), error: vi.fn() };

describe('HoneyComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      getLookups: vi.fn(() => of(wrap(lookups))),
      listApiaries: vi.fn(() => of(wrap([apiary('a-1')]))),
      listIntakes: vi.fn(() =>
        of(
          wrap([
            {
              id: 'i-1',
              apiary_id: 'a-1',
              extraction_batch_id: null,
              harvested_on: '2026-05-20',
              botanical_origin: 'acacia',
              supers_count: 4,
              gross_weight_kg: '100.00',
              net_weight_kg: '60.00',
              notes: null,
            },
          ]),
        ),
      ),
      listBatches: vi.fn(() =>
        of(
          wrap([
            batch('b-1', {
              moisture_pct: '18.4',
              moisture_status: 'warning',
              quality_warnings: ['moisture_warning'],
              jarred_kg: 20,
            }),
            batch('b-2', {
              lot_code: 'HNY-2026-CHE-001',
              moisture_pct: '21.0',
              moisture_status: 'critical',
              quality_warnings: ['moisture_critical'],
              is_marketable: false,
            }),
          ]),
        ),
      ),
      createIntake: vi.fn(() => of(wrap({ id: 'i-2' }))),
      createBatch: vi.fn(() => of(wrap(batch('b-3')))),
      saveAnalysis: vi.fn(() => of(wrap(batch('b-1')))),
      createJarringRun: vi.fn(() => of(wrap({ id: 'j-1' }))),
      traceBackward: vi.fn(() => of(wrap(backwardTrace))),
      traceForward: vi.fn(() => of(wrap({ direction: 'forward', batches: [] }))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: BeekeepingApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => true } },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(HoneyComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('lists the batches with the moisture colour and the quality warnings', async () => {
    const fixture = await render();
    const root = fixture.nativeElement as HTMLElement;
    // Only the active tab is rendered: open the batches tab (second one) first.
    root.querySelectorAll<HTMLElement>('.ant-tabs-tab')[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const text = root.textContent ?? '';

    expect(text).toContain('HNY-2026-ACA-001');
    expect(text).toContain('HNY-2026-CHE-001');
    expect(text).toContain('beekeeping.warning.moisture_warning');
    expect(text).toContain('beekeeping.warning.moisture_critical');
  });

  it('shows what is left in a batch after the jarring runs', async () => {
    const fixture = await render();

    expect(fixture.componentInstance.remaining(batch('b-1', { jarred_kg: 20 }))).toBe('40.00');
    expect(fixture.componentInstance.remaining(batch('b-1', { jarred_kg: 90 }))).toBe('0.00');
  });

  it('validates the super intake against the gross weight', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.patchIntake({
      apiary_id: 'a-1',
      botanical_origin: 'acacia',
      gross_weight_kg: 50,
      net_weight_kg: 60,
    });
    expect(component.intakeValid()).toBe(false);
    component.patchIntake({ net_weight_kg: 40 });
    expect(component.intakeValid()).toBe(true);
  });

  it('records an intake and clears the form', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;
    component.patchIntake({
      apiary_id: 'a-1',
      botanical_origin: 'acacia',
      gross_weight_kg: 50,
      net_weight_kg: 40,
    });

    await component.addIntake();

    expect(api['createIntake']).toHaveBeenCalledWith(
      expect.objectContaining({ apiary_id: 'a-1', net_weight_kg: 40, botanical_origin: 'acacia' }),
    );
    expect(messageSpy.success).toHaveBeenCalledWith('beekeeping.message.intakeRecorded');
    expect(component.intake().net_weight_kg).toBeNull();
  });

  it('creates a batch from the pending intakes', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.patchBatch({ intake_ids: ['i-1'], tank_code: 'MAT-1' });
    await component.createBatch();

    expect(api['createBatch']).toHaveBeenCalledWith(
      expect.objectContaining({ intake_ids: ['i-1'], tank_code: 'MAT-1' }),
    );
  });

  it('grades the analysis live while the values are typed', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.openAnalysis(batch('b-1'));
    component.patchAnalysis({ moisture_pct: 18.5, hmf_mg_kg: 35 });
    expect(component.moistureLive()).toBe('warning');
    expect(component.hmfLive()).toBe('warning');

    component.patchAnalysis({ moisture_pct: 20.5, hmf_mg_kg: 41 });
    expect(component.moistureLive()).toBe('critical');
    expect(component.hmfLive()).toBe('critical');
  });

  it('saves the analysis of a batch and closes the form', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;
    component.openAnalysis(batch('b-1'));
    component.patchAnalysis({ moisture_pct: 17.2, hmf_mg_kg: 10, tank_code: 'MAT-3' });

    await component.saveAnalysis();

    expect(api['saveAnalysis']).toHaveBeenCalledWith(
      'b-1',
      expect.objectContaining({ moisture_pct: 17.2, tank_code: 'MAT-3' }),
    );
    expect(component.analysisBatch()).toBeNull();
  });

  it('only lets the jarring run fit in what the batch still holds', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.openJarring(batch('b-1', { extracted_kg: '60.00', jarred_kg: 20 }));
    component.patchJarring({ jar_format_g: 500, jars_count: 80 });
    expect(component.jarringKg()).toBe(40);
    expect(component.jarringOk()).toBe(true);

    component.patchJarring({ jars_count: 81 });
    expect(component.jarringOk()).toBe(false);
  });

  it('needs the jar article when the stock comes from a warehouse', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.openJarring(batch('b-1'));
    component.patchJarring({ jars_count: 2, warehouse_id: 'w-1' });
    expect(component.jarringOk()).toBe(false);
    component.patchJarring({ jar_product_id: 'p-1' });
    expect(component.jarringOk()).toBe(true);
  });

  it('jars the honey and closes the form', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;
    component.openJarring(batch('b-1', { extracted_kg: '60.00' }));
    component.patchJarring({ jar_format_g: 250, jars_count: 12 });

    await component.saveJarring();

    expect(api['createJarringRun']).toHaveBeenCalledWith(
      'b-1',
      expect.objectContaining({ jar_format_g: 250, jars_count: 12 }),
    );
    expect(component.jarringBatch()).toBeNull();
  });

  it('traces a jar lot back and an apiary forward', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    await component.traceLot('HNY-2026-ACA-001-500-01');
    expect(api['traceBackward']).toHaveBeenCalledWith('HNY-2026-ACA-001-500-01');
    expect(component.honey.trace()?.direction).toBe('backward');

    await component.traceApiary('a-1');
    expect(api['traceForward']).toHaveBeenCalledWith('apiary', 'a-1');
    expect(component.honey.trace()?.direction).toBe('forward');
  });
});
