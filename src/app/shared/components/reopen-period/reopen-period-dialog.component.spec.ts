import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { ReopenPeriodDialogComponent } from './reopen-period-dialog.component';

@Component({
  imports: [ReopenPeriodDialogComponent],
  template: `
    <app-reopen-period-dialog
      title="Reopen 2026-11?"
      [visible]="visible()"
      [busy]="busy()"
      (confirmed)="confirmed($event)"
      (cancelled)="visible.set(false)"
    />
  `,
})
class HostComponent {
  readonly visible = signal(false);
  readonly busy = signal(false);
  readonly confirmed = vi.fn();
}

describe('ReopenPeriodDialogComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [{ provide: I18nService, useValue: { translate: (key: string) => `t:${key}` } }],
    });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    await open();
  });

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function open(): Promise<void> {
    host.visible.set(true);
    await settle();
  }

  const textarea = () => document.querySelector('#reopen-period-reason') as HTMLTextAreaElement;
  const buttons = () =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('.ant-modal-footer button'));
  const okButton = () => buttons()[1];

  async function type(reason: string): Promise<void> {
    textarea().value = reason;
    textarea().dispatchEvent(new Event('input'));
    await settle();
  }

  it('shows the translated title, label and length hint', () => {
    const dialog = document.querySelector('.ant-modal') as HTMLElement;

    expect(dialog.textContent).toContain('Reopen 2026-11?');
    expect(dialog.textContent).toContain('t:period.reopen.reasonRequired');
    expect(dialog.textContent).toContain('t:period.reopen.reasonLength');
    expect(textarea().getAttribute('maxlength')).toBe('500');
  });

  it('keeps the confirm button disabled until the trimmed reason is 3 to 500 characters long', async () => {
    expect(okButton().disabled).toBe(true);

    await type('  ab  ');
    expect(okButton().disabled).toBe(true);

    await type('x'.repeat(501));
    expect(okButton().disabled).toBe(true);

    await type('x'.repeat(500));
    expect(okButton().disabled).toBe(false);

    await type('abc');
    expect(okButton().disabled).toBe(false);
  });

  it('confirms with the trimmed reason and stays open until the caller closes it', async () => {
    await type('  Missing supplier invoice  ');
    okButton().click();
    await settle();

    expect(host.confirmed).toHaveBeenCalledExactlyOnceWith('Missing supplier invoice');
    expect(host.visible()).toBe(true);
    expect(textarea().value).toBe('  Missing supplier invoice  ');
  });

  it('does not confirm a second time while busy', async () => {
    await type('Late adjustment');
    host.busy.set(true);
    await settle();
    okButton().click();

    expect(host.confirmed).not.toHaveBeenCalled();
  });

  it('ignores a confirmation that gets past the button while invalid or busy', async () => {
    const confirmFromModal = () =>
      fixture.debugElement.query(By.css('nz-modal')).triggerEventHandler('nzOnOk');

    await type('ab');
    confirmFromModal();

    await type('Late adjustment');
    host.busy.set(true);
    await settle();
    confirmFromModal();

    expect(host.confirmed).not.toHaveBeenCalled();
  });

  it('cancels, and starts empty the next time', async () => {
    await type('Late adjustment');
    buttons()[0].click();
    await settle();

    expect(host.visible()).toBe(false);
    expect(host.confirmed).not.toHaveBeenCalled();

    await open();
    expect(textarea().value).toBe('');
  });
});
