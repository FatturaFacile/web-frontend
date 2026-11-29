import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core';
import { DocumentLocaleSelectComponent } from './document-locale-select.component';

describe('DocumentLocaleSelectComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: I18nService, useValue: { translate: vi.fn((key: string) => key) } }],
    });
  });

  function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(DocumentLocaleSelectComponent);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture;
  }

  it('lets the user choose the language of a draft document', () => {
    const fixture = render({ status: 'draft', locale: 'de-CH' });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('nz-select')?.classList.contains('ant-select-disabled')).toBe(false);
    expect(root.querySelector('[data-testid="locale-locked"]')).toBeNull();
  });

  it.each(['issued', 'posted', 'paid', 'cancelled'])('freezes the language once the document is %s', (status) => {
    const fixture = render({ status, locale: 'de-CH' });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('nz-select')?.classList.contains('ant-select-disabled')).toBe(true);
    expect(root.querySelector('[data-testid="locale-locked"]')?.textContent).toContain('document.locale.locked');
  });

  it('offers every supported locale unless the company limits them', () => {
    const all = render({});
    expect((all.componentInstance as unknown as { options(): readonly string[] }).options()).toEqual([
      'it-CH',
      'de-CH',
      'fr-CH',
      'it-IT',
      'en',
    ]);

    const limited = render({ activeLocales: ['it-CH', 'en'] });
    expect((limited.componentInstance as unknown as { options(): readonly string[] }).options()).toEqual(['it-CH', 'en']);
  });

  it('writes a new choice back through the two-way locale model', () => {
    const fixture = render({ locale: 'it-CH' });
    const seen: (string | null)[] = [];
    fixture.componentInstance.locale.subscribe((value) => seen.push(value));

    fixture.componentInstance.locale.set('fr-CH');

    expect(seen).toEqual(['fr-CH']);
  });
});
