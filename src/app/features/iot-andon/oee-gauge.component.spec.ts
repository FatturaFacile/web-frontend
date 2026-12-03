import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { OeeGaugeComponent } from './oee-gauge.component';

function render(value: number | null, label = 'OEE'): HTMLElement {
  const fixture = TestBed.createComponent(OeeGaugeComponent);
  fixture.componentRef.setInput('value', value);
  fixture.componentRef.setInput('label', label);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('OeeGaugeComponent', () => {
  it('shows the rounded percentage and the label', () => {
    const element = render(86.4, 'Availability');

    expect(element.textContent).toContain('86%');
    expect(element.textContent).toContain('Availability');
  });

  it('colours the arc by threshold', () => {
    expect(render(30).querySelector('[data-test="gauge-arc"]')?.getAttribute('stroke')).toBe('#cf1322');
    expect(render(70).querySelector('[data-test="gauge-arc"]')?.getAttribute('stroke')).toBe('#d48806');
    expect(render(95).querySelector('[data-test="gauge-arc"]')?.getAttribute('stroke')).toBe('#237804');
  });

  it('clamps out-of-range and missing values', () => {
    expect(render(250).textContent).toContain('100%');
    expect(render(null).textContent).toContain('0%');
  });
});
