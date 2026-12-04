import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18nService } from '@core/i18n';
import { GrLine, RaiseNcrPayload } from '@domain/goods-receiving/goods-receiving.models';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { GrRaiseNcrModalComponent } from './gr-raise-ncr-modal.component';

/** Protected members of the modal that the spec drives. */
interface ModalHarness {
  severity: { set(v: string): void };
  quantity: { set(v: number): void; (): number };
  description: { set(v: string): void };
  valid: () => boolean;
  submit(): void;
}

describe('GrRaiseNcrModalComponent', () => {
  const line = { id: 'l-1', item_sku: 'SKU-1', description: 'Bolts', received_quantity: 10 } as GrLine;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GrRaiseNcrModalComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: I18nService, useValue: { currentLanguage: signal<'en'>('en'), translate: vi.fn((key: string) => key) } },
      ],
    });
  });

  function open() {
    const fixture = TestBed.createComponent(GrRaiseNcrModalComponent);
    fixture.componentRef.setInput('line', line);
    fixture.detectChanges();
    const raised: RaiseNcrPayload[] = [];
    fixture.componentInstance.raised.subscribe((payload) => raised.push(payload));
    return { modal: fixture.componentInstance as unknown as ModalHarness, raised, fixture };
  }

  it('starts from the whole received quantity with a minor severity', () => {
    const { modal, raised } = open();

    expect(modal.quantity()).toBe(10);
    expect(modal.valid()).toBe(true);
    modal.submit();
    expect(raised).toEqual([{ severity: 'minor', quantity: 10 }]);
  });

  it('emits the chosen severity, quantity and a trimmed description', () => {
    const { modal, raised } = open();

    modal.severity.set('critical');
    modal.quantity.set(4);
    modal.description.set('  Cracked housing  ');
    modal.submit();

    expect(raised).toEqual([{ severity: 'critical', quantity: 4, description: 'Cracked housing' }]);
  });

  it('refuses a quantity of zero or above the received one', () => {
    const { modal, raised } = open();

    modal.quantity.set(0);
    expect(modal.valid()).toBe(false);
    modal.quantity.set(11);
    expect(modal.valid()).toBe(false);
    modal.submit();

    expect(raised).toEqual([]);
  });
});
