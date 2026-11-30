import { TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, LocalizationApiService, ResourceTranslations } from '@core';
import { TranslatableFieldsComponent } from './translatable-fields.component';

const response = (overrides: Partial<ResourceTranslations> = {}): { success: boolean; message: string; data: ResourceTranslations } => ({
  success: true,
  message: 'ok',
  data: {
    resource: 'products',
    id: 'p-1',
    fields: ['name', 'description'],
    active_locales: ['it-CH', 'de-CH'],
    locales: [
      { locale: 'it-CH', values: { name: 'Sedia', description: 'Sedia in legno' }, filled: 2, total: 2, percent: 100 },
      { locale: 'de-CH', values: { name: 'Stuhl', description: null }, filled: 1, total: 2, percent: 50 },
    ],
    completeness: { filled: 3, total: 4, percent: 75 },
    ...overrides,
  },
});

describe('TranslatableFieldsComponent', () => {
  let api: { getResourceTranslations: ReturnType<typeof vi.fn>; updateResourceTranslations: ReturnType<typeof vi.fn> };
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = {
      getResourceTranslations: vi.fn().mockReturnValue(of(response())),
      updateResourceTranslations: vi.fn().mockReturnValue(of(response())),
    };
    message = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: LocalizationApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: { translate: vi.fn((key: string) => key) } },
      ],
    });
  });

  async function render(canWrite = true) {
    const fixture = TestBed.createComponent(TranslatableFieldsComponent);
    fixture.componentRef.setInput('resource', 'products');
    fixture.componentRef.setInput('resourceId', 'p-1');
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('loads the texts of the record and shows one tab per active locale', async () => {
    const fixture = await render();
    const root = fixture.nativeElement as HTMLElement;

    expect(api.getResourceTranslations).toHaveBeenCalledWith('products', 'p-1');
    const titles = Array.from(root.querySelectorAll('.tab-title')).map((el) => el.getAttribute('data-locale'));
    expect(titles).toEqual(['it-CH', 'de-CH']);
    expect(root.textContent).toContain('common.locale.it_CH');
    expect(root.textContent).toContain('common.locale.de_CH');
  });

  it('shows the completeness percentage of every locale as a badge', async () => {
    const fixture = await render();
    const badges = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.tab-title')).map((el) => el.textContent ?? '');

    expect(badges[0]).toContain('100%');
    expect(badges[1]).toContain('50%');
  });

  it('recomputes the completeness while the user types', async () => {
    const fixture = await render();
    const component = fixture.componentInstance as unknown as {
      setValue(locale: string, field: string, value: string): void;
      localeProgress(locale: string): { percent: number };
      completeness(): { filled: number; total: number; percent: number };
    };

    expect(component.localeProgress('de-CH').percent).toBe(50);
    component.setValue('de-CH', 'description', 'Holzstuhl');
    expect(component.localeProgress('de-CH').percent).toBe(100);
    expect(component.completeness()).toEqual({ filled: 4, total: 4, percent: 100 });
  });

  it('saves every locale, sending blanks as null, and reports the result', async () => {
    const fixture = await render();
    const component = fixture.componentInstance as unknown as {
      setValue(locale: string, field: string, value: string): void;
      save(): void;
    };
    const saved = vi.fn();
    fixture.componentInstance.saved.subscribe(saved);

    component.setValue('de-CH', 'description', '  Holzstuhl ');
    component.setValue('it-CH', 'description', '   ');
    component.save();

    expect(api.updateResourceTranslations).toHaveBeenCalledWith('products', 'p-1', {
      'it-CH': { name: 'Sedia', description: null },
      'de-CH': { name: 'Stuhl', description: 'Holzstuhl' },
    });
    expect(message.success).toHaveBeenCalledWith('translatable.saved');
    expect(saved).toHaveBeenCalledTimes(1);
  });

  it('offers no save button and disables the inputs when the user cannot write', async () => {
    const fixture = await render(false);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('button:not(.ant-tabs-nav-more)')).toBeNull();
    const inputs = Array.from(root.querySelectorAll<HTMLInputElement>('input.ant-input, textarea.ant-input'));
    expect(inputs.length).toBeGreaterThan(0);
    expect(inputs.every((input) => input.disabled)).toBe(true);
  });

  it('shows an error alert when the texts cannot be loaded', async () => {
    api.getResourceTranslations.mockReturnValue(throwError(() => new Error('boom')));
    const fixture = await render();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('translatable.load_failed');
  });
});
