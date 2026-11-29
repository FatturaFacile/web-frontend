import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, LocalizationApiService, TranslationImportResult } from '@core';
import { TranslationsImportModalComponent } from './translations-import-modal.component';

const preview = (overrides: Partial<TranslationImportResult> = {}): TranslationImportResult => ({
  dry_run: true,
  summary: { created: 1, updated: 1, unchanged: 0, rejected: 0 },
  has_errors: false,
  rows: [
    { row: 2, key: 'invoicing.title', locale: 'de-CH', action: 'update', old_value: 'Rechnung', new_value: 'Faktura', errors: [] },
    { row: 3, key: 'invoicing.footer', locale: 'de-CH', action: 'create', old_value: null, new_value: 'Danke', errors: [] },
  ],
  ...overrides,
});

const envelope = (data: TranslationImportResult) => ({ success: true, message: 'ok', data });

interface ModalInternals {
  result(): TranslationImportResult | null;
  busy(): boolean;
  canConfirm(): boolean;
  onFile(event: Event): void;
  confirm(): void;
  close(): void;
}

describe('TranslationsImportModalComponent', () => {
  let api: { importTranslations: ReturnType<typeof vi.fn> };
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  const file = new File(['key,de-CH\ninvoicing.title,Faktura'], 'translations.csv', { type: 'text/csv' });

  const pick = (modal: ModalInternals): void =>
    modal.onFile({ target: { files: { item: () => file } } } as unknown as Event);

  beforeEach(() => {
    api = { importTranslations: vi.fn().mockReturnValue(of(envelope(preview()))) };
    message = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: LocalizationApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: { translate: vi.fn((key: string) => key) } },
      ],
    });
  });

  function create() {
    const fixture = TestBed.createComponent(TranslationsImportModalComponent);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    return { fixture, modal: fixture.componentInstance as unknown as ModalInternals };
  }

  it('sends the chosen file as a dry run and shows the diff preview', () => {
    const { fixture, modal } = create();

    pick(modal);
    fixture.detectChanges();

    expect(api.importTranslations).toHaveBeenCalledWith(file, true);
    expect(modal.result()?.rows).toHaveLength(2);
    const text = document.body.textContent ?? '';
    expect(text).toContain('invoicing.title');
    expect(text).toContain('Rechnung');
    expect(text).toContain('Faktura');
  });

  it('allows confirming a clean preview that changes something', () => {
    const { modal } = create();

    pick(modal);

    expect(modal.canConfirm()).toBe(true);
  });

  it('refuses to confirm a preview with row errors', () => {
    api.importTranslations.mockReturnValue(
      of(
        envelope(
          preview({
            has_errors: true,
            summary: { created: 0, updated: 0, unchanged: 0, rejected: 1 },
            rows: [{ row: 2, key: 'bad key', locale: 'xx', action: 'rejected', old_value: null, new_value: 'x', errors: ['invalid locale'] }],
          }),
        ),
      ),
    );
    const { modal } = create();

    pick(modal);

    expect(modal.canConfirm()).toBe(false);
    modal.confirm();
    expect(api.importTranslations).toHaveBeenCalledTimes(1);
  });

  it('refuses to confirm a preview with nothing to change', () => {
    api.importTranslations.mockReturnValue(of(envelope(preview({ summary: { created: 0, updated: 0, unchanged: 2, rejected: 0 } }))));
    const { modal } = create();

    pick(modal);

    expect(modal.canConfirm()).toBe(false);
  });

  it('confirms by sending the same file for real and reports the import', () => {
    api.importTranslations
      .mockReturnValueOnce(of(envelope(preview())))
      .mockReturnValueOnce(of(envelope(preview({ dry_run: false }))));
    const { fixture, modal } = create();
    const imported = vi.fn();
    fixture.componentInstance.imported.subscribe(imported);

    pick(modal);
    modal.confirm();

    expect(api.importTranslations).toHaveBeenNthCalledWith(2, file, false);
    expect(message.success).toHaveBeenCalledWith('settings.translations.import.done');
    expect(imported).toHaveBeenCalledTimes(1);
    expect(modal.result()).toBeNull();
  });

  it('tells the user a locked key is in the file when the API answers 403', () => {
    api.importTranslations.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const { modal } = create();

    pick(modal);

    expect(message.error).toHaveBeenCalledWith('settings.translations.import.locked');
    expect(modal.canConfirm()).toBe(false);
  });

  it('shows the rows of a 422 answer instead of a generic failure', () => {
    const rejected = preview({ has_errors: true, rows: [{ row: 2, key: 'a.b', locale: 'de-CH', action: 'rejected', old_value: null, new_value: '', errors: ['empty value'] }] });
    api.importTranslations.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: { data: rejected } })));
    const { modal } = create();

    pick(modal);

    expect(modal.result()?.rows[0].errors).toEqual(['empty value']);
    expect(message.error).not.toHaveBeenCalled();
  });

  it('forgets the file when it is closed', () => {
    const { fixture, modal } = create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    pick(modal);

    modal.close();

    expect(modal.result()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
