import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PermissionsService } from '@core';
import { ToastService } from '@shared/ui/toast/toast.service';
import { NumberingSeriesComponent, numberingTypeKey } from './numbering-series.component';
import { documentTypes, series } from './numbering-series.fixtures';
import { NumberingSeriesStore } from './numbering-series.store';

describe('NumberingSeriesComponent', () => {
  const store = {
    series: signal([series()]),
    documentTypes: signal(documentTypes()),
    filters: signal({}),
    loading: signal(false),
    saving: signal(false),
    error: signal<string | null>(null),
    load: vi.fn(() => Promise.resolve(true)),
    setFilters: vi.fn(() => Promise.resolve(true)),
    create: vi.fn(() => Promise.resolve(true)),
    update: vi.fn(() => Promise.resolve(true)),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [NumberingSeriesComponent],
      providers: [
        { provide: PermissionsService, useValue: { canWrite: () => true } },
        { provide: ToastService, useValue: { success: vi.fn() } },
        { provide: I18nService, useValue: { translate: (key: string) => key, translations: signal({}) } },
      ],
    });
    TestBed.overrideComponent(NumberingSeriesComponent, {
      set: { providers: [{ provide: NumberingSeriesStore, useValue: store }] },
    });
  });

  const create = (): NumberingSeriesComponent => TestBed.createComponent(NumberingSeriesComponent).componentInstance;

  it('loads the series on init', () => {
    const fixture = TestBed.createComponent(NumberingSeriesComponent);
    fixture.detectChanges();
    expect(store.load).toHaveBeenCalled();
  });

  it('builds the translation key of a document type', () => {
    expect(numberingTypeKey('credit_note')).toBe('NUMBERING.TYPE.CREDIT_NOTE');
  });

  it('proposes the default prefix of the chosen type and previews the first number', () => {
    const component = create() as unknown as {
      openCreate(): void;
      selectType(type: string): void;
      preview(): string;
      form(): { prefix: string };
    };
    component.openCreate();
    component.selectType('proforma');
    expect(component.form().prefix).toBe('PF-');
    expect(component.preview()).toMatch(/^PF-\d{4}-0001$/);
  });

  it('freezes prefix and next number of a series that issued numbers and only sends the width', async () => {
    const component = create() as unknown as {
      openEdit(row: ReturnType<typeof series>): void;
      patch(change: { padding: number }): void;
      save(): Promise<void>;
      form(): { frozen: boolean; minPadding: number };
    };
    component.openEdit(series());
    expect(component.form().frozen).toBe(true);
    expect(component.form().minPadding).toBe(4);
    component.patch({ padding: 6 });
    await component.save();
    expect(store.update).toHaveBeenCalledWith('series-1', { padding: 6 });
  });

  it('sends every field when an unused series is edited', async () => {
    const component = create() as unknown as {
      openEdit(row: ReturnType<typeof series>): void;
      save(): Promise<void>;
    };
    component.openEdit(series({ in_use: false, last_number: 0, next_number: 1 }));
    await component.save();
    expect(store.update).toHaveBeenCalledWith('series-1', { prefix: 'FT/A-', padding: 4, next_number: 1 });
  });

  it('creates a series with the chosen type, year and numbering', async () => {
    const component = create() as unknown as { openCreate(): void; save(): Promise<void> };
    component.openCreate();
    await component.save();
    expect(store.create).toHaveBeenCalledWith(
      expect.objectContaining({ document_type: 'invoice', prefix: 'INV-', padding: 4, next_number: 1 }),
    );
  });
});
