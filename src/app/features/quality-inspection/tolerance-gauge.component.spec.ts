import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@core';
import { ToleranceGaugeComponent } from './tolerance-gauge.component';

describe('ToleranceGaugeComponent', () => {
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

  function render(value: number | null): ComponentFixture<ToleranceGaugeComponent> {
    const fixture = TestBed.createComponent(ToleranceGaugeComponent);
    fixture.componentRef.setInput('lsl', 9.9);
    fixture.componentRef.setInput('nominal', 10);
    fixture.componentRef.setInput('usl', 10.1);
    fixture.componentRef.setInput('value', value);
    fixture.detectChanges();
    return fixture;
  }

  const find = (fixture: ComponentFixture<unknown>, name: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-test="${name}"]`);

  it('shows a green pass badge for a value inside LSL and USL', () => {
    const fixture = render(10.02);

    expect(find(fixture, 'gauge')?.getAttribute('data-state')).toBe('pass');
    expect(find(fixture, 'gauge-badge')?.textContent).toContain('QI.V.pass');
    expect(find(fixture, 'gauge-value')).not.toBeNull();
  });

  it('accepts the limits themselves', () => {
    expect(find(render(9.9), 'gauge')?.getAttribute('data-state')).toBe('pass');
    expect(find(render(10.1), 'gauge')?.getAttribute('data-state')).toBe('pass');
  });

  it('shows a red fail badge for a value outside the tolerance band', () => {
    const above = render(10.2);
    const below = render(9.5);

    expect(find(above, 'gauge')?.getAttribute('data-state')).toBe('fail');
    expect(find(above, 'gauge-badge')?.textContent).toContain('QI.V.fail');
    expect(find(below, 'gauge')?.getAttribute('data-state')).toBe('fail');
  });

  it('shows no badge and no value mark until a value is entered', () => {
    const fixture = render(null);

    expect(find(fixture, 'gauge')?.getAttribute('data-state')).toBe('empty');
    expect(find(fixture, 'gauge-badge')).toBeNull();
    expect(find(fixture, 'gauge-value')).toBeNull();
  });

  it('follows the value when it changes', () => {
    const fixture = render(10);
    expect(find(fixture, 'gauge')?.getAttribute('data-state')).toBe('pass');

    fixture.componentRef.setInput('value', 12);
    fixture.detectChanges();

    expect(find(fixture, 'gauge')?.getAttribute('data-state')).toBe('fail');
  });
});
