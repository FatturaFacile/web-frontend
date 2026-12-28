import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ExportButtonsComponent, ExportFormat } from './export-buttons.component';

describe('ExportButtonsComponent', () => {
  let fixture: ComponentFixture<ExportButtonsComponent>;
  let element: HTMLElement;
  let requested: ExportFormat[];

  const button = (format: ExportFormat) =>
    element.querySelector(`[data-format="${format}"]`) as HTMLButtonElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExportButtonsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(ExportButtonsComponent);
    element = fixture.nativeElement as HTMLElement;
    requested = [];
    fixture.componentInstance.exportRequested.subscribe((format) => requested.push(format));
    fixture.componentRef.setInput('formats', ['pdf', 'csv']);
    fixture.detectChanges();
  });

  it('is a labelled group with one button per format', () => {
    const group = element.querySelector('[role="group"]');
    expect(group?.getAttribute('aria-label')).toBe('TOOLS.COMMON.EXPORT_GROUP');
    expect(element.querySelectorAll('button')).toHaveLength(2);
    expect(button('pdf').textContent).toContain('TOOLS.COMMON.EXPORT_PDF');
  });

  it('emits the chosen format', () => {
    button('csv').click();

    expect(requested).toEqual(['csv']);
  });

  it('spins the busy format and blocks every button', () => {
    fixture.componentRef.setInput('busy', 'pdf');
    fixture.detectChanges();

    expect(button('pdf').classList).toContain('ant-btn-loading');
    expect(button('csv').disabled).toBe(true);
    button('csv').click();
    expect(requested).toEqual([]);
  });

  it('can be disabled', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    expect(button('pdf').disabled).toBe(true);
  });
});
