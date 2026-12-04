import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdrLoadAssessment, TranslateService } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdrLoadPanelComponent } from './adr-load-panel.component';

const translating = {
  instant: (key: string) => key,
  translate: (key: string, params?: Record<string, string | number>) => (params ? `${key} ${JSON.stringify(params)}` : key),
  currentLanguage: signal('en'),
  setLanguage: vi.fn(() => Promise.resolve({})),
};

const assessment = (overrides: Partial<AdrLoadAssessment> = {}): AdrLoadAssessment => ({
  has_dangerous_goods: true,
  total_points: 150,
  threshold: 1000,
  requires_full_adr: false,
  blocked: false,
  violations: [],
  warnings: [],
  ...overrides,
});

describe('AdrLoadPanelComponent', () => {
  let fixture: ComponentFixture<AdrLoadPanelComponent>;

  const render = (value: AdrLoadAssessment | null, compact = false): HTMLElement => {
    fixture = TestBed.createComponent(AdrLoadPanelComponent);
    fixture.componentRef.setInput('assessment', value);
    fixture.componentRef.setInput('compact', compact);
    fixture.detectChanges();

    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: TranslateService, useValue: translating }] });
  });

  it('shows nothing in compact mode when the load has no dangerous goods', () => {
    expect(render(assessment({ has_dangerous_goods: false }), true).querySelector('[data-test="adr-badge"]')).toBeNull();
  });

  it('shows the points in the compact badge', () => {
    const badge = render(assessment({ total_points: 150.456 }), true).querySelector('[data-test="adr-badge"]');

    expect(badge?.textContent).toContain('ADR_LOAD.BADGE');
    expect(badge?.textContent).toContain('150.46');
  });

  it('explains that a load without dangerous goods has nothing to check', () => {
    expect(render(assessment({ has_dangerous_goods: false })).querySelector('[data-test="adr-none"]')).not.toBeNull();
  });

  it('shows the points against the threshold and the exempt regime', () => {
    const element = render(assessment());

    expect(element.querySelector('[data-test="adr-points"]')?.textContent).toContain('150');
    expect(element.querySelector('[data-test="adr-points"]')?.textContent).toContain('"threshold":1000');
    expect(element.querySelector('[data-test="adr-regime"]')?.textContent).toContain('ADR_LOAD.EXEMPT');
    expect(element.querySelector('[data-test="adr-compatible"]')).not.toBeNull();
    expect(element.querySelector('[data-test="adr-blocked"]')).toBeNull();
  });

  it('lists the incompatible pairs and blocks when goods cannot be loaded together', () => {
    const element = render(
      assessment({
        total_points: 1200,
        requires_full_adr: true,
        blocked: true,
        violations: [
          {
            un_number_a: '1263',
            un_number_b: '1942',
            class_a: '3',
            class_b: '5.1',
            rule: 'prohibited',
            reason_code: 'OXIDISER_FLAMMABLE_LIQUID',
            reason: 'No common loading.',
          },
        ],
        warnings: [{ code: 'FULL_ADR_REQUIRED', severity: 'warning', text: 'Full ADR required.' }],
      }),
    );

    expect(element.querySelectorAll('[data-test="adr-violation"]')).toHaveLength(1);
    expect(element.querySelector('[data-test="adr-violation"]')?.textContent).toContain('"a":"1263"');
    expect(element.querySelector('[data-test="adr-violation"]')?.textContent).toContain('No common loading.');
    expect(element.querySelector('[data-test="adr-regime"]')?.textContent).toContain('ADR_LOAD.FULL_ADR');
    expect(element.querySelector('[data-test="adr-blocked"]')).not.toBeNull();
    expect(element.querySelectorAll('[data-test="adr-warning"]')).toHaveLength(1);
  });
});
