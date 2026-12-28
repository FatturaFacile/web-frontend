import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { KpiCardComponent } from './kpi-card.component';

describe('KpiCardComponent', () => {
  let fixture: ComponentFixture<KpiCardComponent>;
  let element: HTMLElement;

  const set = (name: string, value: unknown): void => {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [KpiCardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(KpiCardComponent);
    element = fixture.nativeElement as HTMLElement;
    set('labelKey', 'TOOLS.NET');
  });

  it('shows the label and a dash while there is no value', () => {
    expect(element.textContent).toContain('TOOLS.NET');
    expect(element.textContent).toContain('—');
    expect(element.querySelector('.hint')).toBeNull();
  });

  it('shows the formatted value, the hint and the tone', () => {
    set('value', "CHF 1'234.50");
    set('hintKey', 'TOOLS.GROSS');
    set('tone', 'danger');

    expect(element.textContent).toContain("CHF 1'234.50");
    expect(element.querySelector('.hint')?.textContent).toContain('TOOLS.GROSS');
    expect(element.querySelector<HTMLElement>('.ant-statistic-content')?.style.color).toBe(
      'var(--ff-color-danger)',
    );
  });

  it('shows a placeholder while loading', () => {
    set('loading', true);

    expect(element.querySelector('.ant-card-loading, .ant-skeleton')).not.toBeNull();
  });
});
