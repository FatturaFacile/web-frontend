import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { i18nStub } from '../testing/supplier-area-fixtures';
import { fillPlaceholders, SupplierTranslatePipe, SupplierTranslator } from './supplier-translator.service';

describe('fillPlaceholders', () => {
  it('fills both placeholder syntaxes of the four dictionaries', () => {
    expect(fillPlaceholders('{{days}} days / {days} days', { days: 3 })).toBe('3 days / 3 days');
    expect(fillPlaceholders('{{ name }}', { name: 'Acme' })).toBe('Acme');
  });

  it('keeps a placeholder without a value', () => {
    expect(fillPlaceholders('{{a}} {b}', { a: null })).toBe('{{a}} {b}');
  });
});

@Component({
  imports: [SupplierTranslatePipe],
  template: `<span>{{ 'K.ONE' | st: { n: 2 } }}</span><i>{{ empty | st }}</i>`,
})
class HostComponent {
  empty: string | null = null;
}

describe('SupplierTranslator', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: I18nService, useValue: i18nStub({ 'K.ONE': 'One {{n}}', 'K.TWO': 'Two' }) }],
    });
  });

  it('translates with parameters and answers with the key when unknown', () => {
    const translator = TestBed.inject(SupplierTranslator);
    expect(translator.t('K.ONE', { n: 1 })).toBe('One 1');
    expect(translator.t('K.MISSING')).toBe('K.MISSING');
  });

  it('find() answers null for an unknown key', () => {
    const translator = TestBed.inject(SupplierTranslator);
    expect(translator.find('K.TWO')).toBe('Two');
    expect(translator.find('K.MISSING')).toBeNull();
  });

  it('the st pipe renders the filled text and an empty string for no key', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('span').textContent).toBe('One 2');
    expect(fixture.nativeElement.querySelector('i').textContent).toBe('');
  });
});
