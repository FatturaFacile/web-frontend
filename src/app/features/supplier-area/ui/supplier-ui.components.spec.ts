import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { i18nStub } from '../testing/supplier-area-fixtures';
import { tierColor } from '../domain/rating.model';
import { userStatusColor } from './colors';
import {
  SupplierLanguageSelectorComponent,
  SupplierStateComponent,
  SupplierTagComponent,
} from './supplier-ui.components';

@Component({
  imports: [SupplierStateComponent, SupplierTagComponent],
  template: `
    <app-supplier-state
      [loading]="loading()"
      [error]="error()"
      [empty]="empty()"
      emptyKey="TEST.EMPTY"
      (retry)="retried()"
    >
      <p class="content">content</p>
    </app-supplier-state>
    <app-supplier-tag prefix="TEST.STATUS" [value]="status()" [upper]="upper()" />
  `,
})
class HostComponent {
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly empty = signal(false);
  readonly status = signal<string | null>('open');
  readonly upper = signal(false);
  readonly retried = vi.fn();
}

describe('supplier UI components', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: I18nService, useValue: i18nStub({ 'TEST.STATUS.open': 'Open', 'TEST.STATUS.CLOSED': 'Closed' }) },
      ],
    });
  });

  function host() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    return fixture;
  }

  describe('app-supplier-state', () => {
    it('shows the content when there is nothing to report', () => {
      expect(host().nativeElement.querySelector('.content')).not.toBeNull();
    });

    it('shows only the loading state while loading', () => {
      const fixture = host();
      fixture.componentInstance.loading.set(true);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.content')).toBeNull();
    });

    it('shows the error with a retry button that emits', () => {
      const fixture = host();
      fixture.componentInstance.error.set('Boom');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Boom');
      (fixture.nativeElement.querySelector('button.retry') as HTMLButtonElement).click();
      expect(fixture.componentInstance.retried).toHaveBeenCalledTimes(1);
    });

    it('shows the empty state with its own text', () => {
      const fixture = host();
      fixture.componentInstance.empty.set(true);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('TEST.EMPTY');
      expect(fixture.nativeElement.querySelector('.content')).toBeNull();
    });
  });

  describe('app-supplier-tag', () => {
    it('writes the dictionary text of the value', () => {
      expect(host().nativeElement.querySelector('app-supplier-tag').textContent).toContain('Open');
    });

    it('uses the upper case key when asked and the raw value for an unknown key', () => {
      const fixture = host();
      fixture.componentInstance.status.set('closed');
      fixture.componentInstance.upper.set(true);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-supplier-tag').textContent).toContain('Closed');
      fixture.componentInstance.status.set('other');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-supplier-tag').textContent).toContain('other');
    });

    it('writes nothing for an empty value', () => {
      const fixture = host();
      fixture.componentInstance.status.set(null);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-supplier-tag').textContent.trim()).toBe('');
    });
  });

  describe('app-supplier-language-selector', () => {
    it('offers the four languages and switches the page language', async () => {
      const stub = i18nStub();
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [{ provide: I18nService, useValue: stub }] });
      const fixture = TestBed.createComponent(SupplierLanguageSelectorComponent);
      fixture.detectChanges();
      expect(stub.languages.map((language) => language.code)).toEqual(['it', 'en', 'de', 'fr']);
      (fixture.componentInstance as unknown as { change(code: 'fr'): void }).change('fr');
      await fixture.whenStable();
      expect(stub.currentLanguage()).toBe('fr');
    });
  });

  describe('colors', () => {
    it('maps statuses to tag colours', () => {
      expect(userStatusColor('ACTIVE')).toBe('green');
      expect(userStatusColor('INVITED')).toBe('blue');
      expect(userStatusColor('SUSPENDED')).toBe('red');
      expect(tierColor('A')).toBe('green');
      expect(tierColor('BLOCKED')).toBe('red');
      expect(tierColor(null)).toBe('default');
    });
  });
});
