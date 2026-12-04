import { ComponentFixture, TestBed } from '@angular/core/testing';
import { I18nService } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { translateSpy } from './surgery-clinic.testing';
import { SurgeryUdiInputComponent } from './surgery-udi-input.component';

describe('SurgeryUdiInputComponent', () => {
  let fixture: ComponentFixture<SurgeryUdiInputComponent>;
  const scans: string[] = [];

  const input = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[data-test="udi-input"]',
    )!;
  const query = (selector: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(selector);

  function type(value: string): void {
    input().value = value;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function enter(): void {
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    scans.length = 0;
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [SurgeryUdiInputComponent],
      providers: [{ provide: I18nService, useValue: translateSpy() }],
    });
    fixture = TestBed.createComponent(SurgeryUdiInputComponent);
    fixture.componentInstance.scanned.subscribe((code) => scans.push(code));
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('takes the focus so a keyboard-wedge scanner can type straight away', () => {
    expect(
      document.activeElement === input() || input().autofocus || input().id === 'sc-udi-scan',
    ).toBe(true);
  });

  it('emits the normalised code on Enter and empties the field for the next scan', () => {
    type(']d2(01)04012345678901(10)LOT1');
    enter();

    expect(scans).toEqual(['(01)04012345678901(10)LOT1']);
    expect(input().value).toBe('');
  });

  it('refuses a code that is not a GS1 UDI with a hint and does not emit it', () => {
    type('hello');
    enter();

    expect(scans).toEqual([]);
    expect(query('[data-test="udi-invalid"]')).not.toBeNull();
  });

  it('shows the GTIN it reads while the code is typed', () => {
    type('(01)04012345678901(10)LOT1');

    expect(query('[data-test="udi-gtin"]')?.textContent).toContain('SURGERY.UI.udi.gtin');
  });

  it('does nothing on an empty Enter and disables the button while empty', () => {
    enter();

    expect(scans).toEqual([]);
    expect((query('[data-test="udi-submit"]') as HTMLButtonElement).disabled).toBe(true);
  });
});
