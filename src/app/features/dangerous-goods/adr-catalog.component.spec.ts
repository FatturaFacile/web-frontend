import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ANIMATION_MODULE_TYPE } from '@angular/core';
import { DangerousGoodsApiService, I18nService } from '@core';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdrCatalogComponent,
  AdrEntryDraft,
  draftOfEntry,
  payloadOfEntry,
} from './adr-catalog.component';
import { envelope, i18nSpy, unEntry } from './dangerous-goods.testing';

interface CatalogInternals {
  draft: { (): AdrEntryDraft | null; set(value: AdrEntryDraft | null): void };
  patch(changes: Partial<AdrEntryDraft>): void;
  patchName(language: 'it' | 'de' | 'fr' | 'en', value: string): void;
  isValid(): boolean;
  save(): Promise<void>;
}

describe('draftOfEntry / payloadOfEntry', () => {
  it('starts a new entry as a class 3 kilogram entry', () => {
    const draft = draftOfEntry(null);

    expect(draft).toMatchObject({
      id: null,
      un_number: '',
      hazard_class: '3',
      transport_category: 3,
      quantity_basis: 'kg',
    });
  });

  it('round-trips an entry and turns the text lists into arrays', () => {
    const draft = draftOfEntry(unEntry('1', { labels: ['3', '6.1'], special_provisions: ['163'] }));
    const payload = payloadOfEntry({ ...draft, labels: ' 3 , 6.1 , ', classification_code: ' ' });

    expect(draft.labels).toBe('3, 6.1');
    expect(payload.labels).toEqual(['3', '6.1']);
    expect(payload.special_provisions).toEqual(['163']);
    expect(payload.classification_code).toBeNull();
    expect(payload.proper_shipping_name_de).toBe('FARBE');
  });
});

describe('AdrCatalogComponent', () => {
  let fixture: ComponentFixture<AdrCatalogComponent>;
  const api = {
    listCatalog: vi.fn(),
    saveCatalogEntry: vi.fn(),
    deleteCatalogEntry: vi.fn(),
    listMixedLoadingRules: vi.fn(),
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const page = (): CatalogInternals => fixture.componentInstance as unknown as CatalogInternals;
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.listMixedLoadingRules.mockReturnValue(
      envelope([{ id: 'r-1', class_a: '1', class_b: '3', rule: 'prohibited' }]),
    );
    api.listCatalog.mockReturnValue(
      envelope([unEntry('1', { is_global: true }), unEntry('2')], {
        current_page: 1,
        per_page: 25,
        total: 2,
        last_page: 1,
      }),
    );
    api.saveCatalogEntry.mockImplementation((payload: object, id: string | null) =>
      envelope({ ...unEntry(id ?? '9'), ...payload }),
    );
    api.deleteCatalogEntry.mockReturnValue(envelope(null));
    await TestBed.configureTestingModule({
      imports: [AdrCatalogComponent],
      providers: [
        { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
        { provide: DangerousGoodsApiService, useValue: api },
        { provide: I18nService, useValue: i18nSpy() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdrCatalogComponent);
    await settle();
  });

  it('loads the catalogue and lists the entries with the badge of their origin', () => {
    const rows = root().querySelectorAll('[data-test="catalog-table"] tbody tr');

    expect(api.listCatalog).toHaveBeenCalledWith({ per_page: 25 });
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('1263');
    expect(rows[0].textContent).toContain('ADR.UI.global_badge');
    expect(rows[1].textContent).toContain('ADR.UI.own_badge');
  });

  it('lets the company edit only its own entries', () => {
    const rows = root().querySelectorAll('[data-test="catalog-table"] tbody tr');

    expect(rows[0].querySelector('[data-test="edit-entry"]')).toBeNull();
    expect(rows[1].querySelector('[data-test="edit-entry"]')).not.toBeNull();
  });

  it('searches with the typed text when enter is pressed', async () => {
    const search = root().querySelector('[data-test="search"]') as HTMLInputElement;
    search.value = ' 1263 ';
    search.dispatchEvent(new Event('input'));
    search.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    await settle();

    expect(api.listCatalog).toHaveBeenLastCalledWith({ per_page: 25, q: '1263' });
  });

  it('shows the error of a failed load', async () => {
    api.listCatalog.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { detail: 'Boom' } })),
    );
    await (fixture.componentInstance as unknown as { reload(): Promise<void> }).reload();
    await settle();

    expect(root().querySelector('[data-test="load-error"]')?.textContent).toContain('Boom');
  });

  it('opens an empty draft from the new entry button', async () => {
    (root().querySelector('[data-test="new-entry"]') as HTMLButtonElement).click();
    await settle();

    expect(page().draft()?.id).toBeNull();
    expect(page().isValid()).toBe(false);
  });

  it('accepts a draft with a four digit UN number and the Italian and English names', () => {
    page().draft.set(draftOfEntry(null));

    page().patch({ un_number: '12' });
    page().patchName('it', 'VERNICE');
    page().patchName('en', 'PAINT');
    expect(page().isValid()).toBe(false);

    page().patch({ un_number: '1263' });
    expect(page().isValid()).toBe(true);
  });

  it('saves a new entry, closes the form and confirms it', async () => {
    page().draft.set(draftOfEntry(null));
    page().patch({ un_number: '3077' });
    page().patchName('it', 'MATERIA');
    page().patchName('en', 'SUBSTANCE');

    await page().save();
    await settle();

    expect(api.saveCatalogEntry).toHaveBeenCalledWith(
      expect.objectContaining({ un_number: '3077', proper_shipping_name_en: 'SUBSTANCE' }),
      null,
    );
    expect(page().draft()).toBeNull();
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain('ADR.UI.saved');
    expect(root().querySelectorAll('[data-test="catalog-table"] tbody tr')).toHaveLength(3);
  });

  it('keeps the form open and shows the refusal when the API rejects the entry', async () => {
    api.saveCatalogEntry.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { code: 'CATALOG_DUPLICATE', detail: 'Duplicate' } }),
      ),
    );
    page().draft.set(draftOfEntry(unEntry('2')));

    await page().save();
    await settle();

    expect(page().draft()).not.toBeNull();
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain('Duplicate');
  });

  it('removes an entry from the list', async () => {
    await (
      fixture.componentInstance as unknown as { remove(entry: object): Promise<void> }
    ).remove(unEntry('2'));
    await settle();

    expect(api.deleteCatalogEntry).toHaveBeenCalledWith('2');
    expect(root().querySelectorAll('[data-test="catalog-table"] tbody tr')).toHaveLength(1);
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain('ADR.UI.deleted');
  });
});
