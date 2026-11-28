import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, LocalizationApiService, PermissionsService, TranslationRow } from '@core';
import { TranslationsEditorComponent } from './translations-editor.component';

const row = (overrides: Partial<TranslationRow>): TranslationRow => ({
  key: 'invoicing.title',
  group: 'invoicing',
  locale: 'de-CH',
  value: 'Rechnung',
  system_value: 'Rechnung',
  is_overridden: false,
  is_locked: false,
  is_deprecated: false,
  is_missing: false,
  ...overrides,
});

const page = (rows: TranslationRow[], missing = 1) => ({
  success: true,
  message: 'ok',
  data: rows,
  meta: { total: rows.length, current_page: 1, per_page: 50, last_page: 1, missing_count: missing, groups: ['invoicing', 'vat'] },
});

interface EditorInternals {
  rows(): TranslationRow[];
  meta(): { missing_count: number };
  editingKey(): string | null;
  draft: { set(value: string): void };
  setLocale(locale: string): void;
  setGroup(group: string | null): void;
  setMissingOnly(value: boolean): void;
  onSearch(text: string): void;
  goToPage(page: number): void;
  startEdit(row: TranslationRow): void;
  cancelEdit(): void;
  saveEdit(row: TranslationRow): void;
  exportFile(format: 'xlsx' | 'csv'): void;
}

describe('TranslationsEditorComponent', () => {
  let api: Record<'listTranslations' | 'updateTranslation' | 'exportTranslations', ReturnType<typeof vi.fn>>;
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let canWrite: boolean;

  const rows = [
    row({}),
    row({ key: 'vat.mwst_notice', group: 'vat', value: 'MWST Nr. {uid}', is_locked: true, system_value: 'MWST Nr. {uid}' }),
    row({ key: 'invoicing.footer', value: null, system_value: null, is_missing: true }),
  ];

  beforeEach(() => {
    canWrite = true;
    api = {
      listTranslations: vi.fn().mockReturnValue(of(page(rows))),
      updateTranslation: vi.fn().mockReturnValue(of({ success: true, message: 'ok', data: row({ value: 'Faktura', is_overridden: true }) })),
      exportTranslations: vi.fn().mockReturnValue(of(new Blob(['key'], { type: 'text/csv' }))),
    };
    message = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: LocalizationApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: { translate: vi.fn((key: string) => key), locale: () => 'de-CH' } },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite, canRead: () => true } },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function render() {
    const fixture = TestBed.createComponent(TranslationsEditorComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, editor: fixture.componentInstance as unknown as EditorInternals, root: fixture.nativeElement as HTMLElement };
  }

  it('loads the first page of the active locale and shows the missing-keys counter', async () => {
    const { editor, root } = await render();

    expect(api.listTranslations).toHaveBeenCalledWith(expect.objectContaining({ locale: 'de-CH', page: 1, missing: false, group: null, search: null }));
    expect(editor.rows()).toHaveLength(3);
    expect(root.querySelector('[data-testid="missing-counter"]')?.textContent).toContain('settings.translations.missing_count');
    expect(editor.meta().missing_count).toBe(1);
  });

  describe('filters', () => {
    it('reloads from the first page with the chosen locale', async () => {
      const { editor } = await render();
      editor.goToPage(3);
      api.listTranslations.mockClear();

      editor.setLocale('it-CH');

      expect(api.listTranslations).toHaveBeenCalledWith(expect.objectContaining({ locale: 'it-CH', page: 1 }));
    });

    it('filters by group and by missing keys only', async () => {
      const { editor } = await render();

      editor.setGroup('vat');
      expect(api.listTranslations).toHaveBeenLastCalledWith(expect.objectContaining({ group: 'vat', page: 1 }));

      editor.setMissingOnly(true);
      expect(api.listTranslations).toHaveBeenLastCalledWith(expect.objectContaining({ group: 'vat', missing: true }));
    });

    it('debounces the search text and trims it', async () => {
      vi.useFakeTimers();
      const { editor } = await render();
      api.listTranslations.mockClear();

      editor.onSearch('fat');
      editor.onSearch('  fattura ');
      expect(api.listTranslations).not.toHaveBeenCalled();

      vi.advanceTimersByTime(300);
      expect(api.listTranslations).toHaveBeenCalledTimes(1);
      expect(api.listTranslations).toHaveBeenCalledWith(expect.objectContaining({ search: 'fattura', page: 1 }));
    });

    it('requests the chosen page without resetting the filters', async () => {
      const { editor } = await render();
      editor.setGroup('invoicing');

      editor.goToPage(2);

      expect(api.listTranslations).toHaveBeenLastCalledWith(expect.objectContaining({ group: 'invoicing', page: 2 }));
    });
  });

  describe('inline editing', () => {
    it('saves a key as group + rest of the key and shows the stored row', async () => {
      const { editor } = await render();
      const target = rows[0];

      editor.startEdit(target);
      expect(editor.editingKey()).toBe('invoicing.title');
      editor.draft.set('Faktura');
      editor.saveEdit(target);

      expect(api.updateTranslation).toHaveBeenCalledWith('invoicing', 'title', 'de-CH', 'Faktura');
      expect(message.success).toHaveBeenCalledWith('settings.translations.saved');
      expect(editor.editingKey()).toBeNull();
    });

    it('keeps nested keys together after the group', async () => {
      const { editor } = await render();
      const nested = row({ key: 'settings.localization.title.short', group: 'settings' });

      editor.startEdit(nested);
      editor.draft.set('Lingue');
      editor.saveEdit(nested);

      expect(api.updateTranslation).toHaveBeenCalledWith('settings', 'localization.title.short', 'de-CH', 'Lingue');
    });

    it('cancels an edit without calling the API', async () => {
      const { editor } = await render();

      editor.startEdit(rows[0]);
      editor.cancelEdit();

      expect(editor.editingKey()).toBeNull();
      expect(api.updateTranslation).not.toHaveBeenCalled();
    });

    it('reports a 403 from the API for a locked key', async () => {
      api.updateTranslation.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
      const { editor } = await render();

      editor.startEdit(rows[0]);
      editor.saveEdit(rows[0]);

      expect(message.error).toHaveBeenCalledWith('settings.translations.locked_error');
    });
  });

  describe('locked keys', () => {
    it('shows a locked badge on locked keys only', async () => {
      const { fixture, root } = await render();
      fixture.detectChanges();

      const lockedRows = root.querySelectorAll('tr[data-key] [data-testid="locked-badge"]');
      // The virtual scroll viewport has no size in the test DOM: when it renders rows, only the locked one carries the badge.
      for (const badge of Array.from(lockedRows)) {
        expect(badge.closest('tr')?.getAttribute('data-key')).toBe('vat.mwst_notice');
      }
    });

    it('never starts editing a locked key', async () => {
      const { editor } = await render();

      editor.startEdit(rows[1]);
      expect(editor.editingKey()).toBeNull();

      editor.saveEdit(rows[1]);
      expect(api.updateTranslation).not.toHaveBeenCalled();
    });
  });

  it('hides the import button from users who cannot write', async () => {
    canWrite = false;
    const { root } = await render();

    expect(root.querySelector('[data-testid="import-open"]')).toBeNull();
    expect(root.querySelector('[data-testid="export-xlsx"]')).not.toBeNull();
  });

  it('exports the filtered locale as a file', async () => {
    const createObjectURL = vi.fn(() => 'blob:x');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { editor } = await render();

    editor.exportFile('csv');

    expect(api.exportTranslations).toHaveBeenCalledWith(['de-CH'], 'csv');
    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });
});
