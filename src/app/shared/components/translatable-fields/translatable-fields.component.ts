import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { LocalizationApiService } from '@core/api/localization-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import { ResourceTranslations, TranslatableResourceSlug } from '@core/models/localization.model';
import { TranslatePipe } from '../../pipes/translate.pipe';

type Drafts = Record<string, Record<string, string>>;

/** Fields that hold running text and get a text area instead of a single line. */
const LONG_FIELDS = new Set(['description', 'invoice_clause', 'body']);

/**
 * Per-locale texts of a master data record (product, category, payment term, ...): one tab per active locale, each with a
 * completeness badge. The record must exist: texts are loaded from and saved to `/{resource}/{id}/translations`.
 */
@Component({
  selector: 'app-translatable-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzAlertModule, NzBadgeModule, NzButtonModule, NzInputModule, NzSpinModule, NzTabsModule, TranslatePipe],
  template: `
    <nz-spin [nzSpinning]="loading()">
      @if (error()) {
        <nz-alert nzType="error" nzShowIcon [nzMessage]="'translatable.load_failed' | translate"></nz-alert>
      }
      @if (data(); as translations) {
        <p class="summary">
          {{ 'translatable.completeness' | translate: { percent: completeness().percent } }}
        </p>
        <nz-tabs>
          @for (locale of translations.locales; track locale.locale) {
            <nz-tab [nzTitle]="titleTpl">
              <ng-template #titleTpl>
                <span class="tab-title" [attr.data-locale]="locale.locale">
                  {{ localeLabelKey(locale.locale) | translate }}
                  <nz-badge
                    [nzCount]="percentTpl"
                    [nzStyle]="{ backgroundColor: localeProgress(locale.locale).percent === 100 ? '#52c41a' : '#faad14' }"
                  ></nz-badge>
                  <ng-template #percentTpl>{{ localeProgress(locale.locale).percent }}%</ng-template>
                </span>
              </ng-template>
              @for (field of translations.fields; track field) {
                <div class="field">
                  <label [for]="fieldId(locale.locale, field)">{{ 'translatable.field.' + field | translate }}</label>
                  @if (isLong(field)) {
                    <textarea
                      nz-input
                      rows="3"
                      [id]="fieldId(locale.locale, field)"
                      [disabled]="!canWrite()"
                      [ngModel]="valueOf(locale.locale, field)"
                      (ngModelChange)="setValue(locale.locale, field, $event)"
                    ></textarea>
                  } @else {
                    <input
                      nz-input
                      [id]="fieldId(locale.locale, field)"
                      [disabled]="!canWrite()"
                      [ngModel]="valueOf(locale.locale, field)"
                      (ngModelChange)="setValue(locale.locale, field, $event)"
                    />
                  }
                </div>
              }
            </nz-tab>
          }
        </nz-tabs>
        @if (canWrite()) {
          <button nz-button nzType="primary" type="button" [nzLoading]="saving()" [disabled]="!dirty()" (click)="save()">
            {{ 'translatable.save' | translate }}
          </button>
        }
      }
    </nz-spin>
  `,
  styles: `
    .summary {
      margin-bottom: 8px;
    }
    .field {
      margin-bottom: 12px;
    }
    .field label {
      display: block;
      margin-bottom: 4px;
    }
    .tab-title nz-badge {
      margin-left: 8px;
    }
  `,
})
export class TranslatableFieldsComponent {
  private readonly api = inject(LocalizationApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly resource = input.required<TranslatableResourceSlug>();
  readonly resourceId = input.required<string>();
  readonly canWrite = input(true);
  readonly saved = output<ResourceTranslations>();

  protected readonly data = signal<ResourceTranslations | null>(null);
  protected readonly drafts = signal<Drafts>({});
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal(false);
  protected readonly dirty = signal(false);

  /** Filled / total over every locale and field, from what is currently typed (not only what was saved). */
  protected readonly completeness = computed(() => {
    const data = this.data();
    if (!data) {
      return { filled: 0, total: 0, percent: 0 };
    }
    const drafts = this.drafts();
    const total = data.locales.length * data.fields.length;
    const filled = data.locales.reduce(
      (sum, locale) => sum + data.fields.filter((field) => (drafts[locale.locale]?.[field] ?? '').trim() !== '').length,
      0,
    );
    return { filled, total, percent: total === 0 ? 0 : Math.round((filled / total) * 100) };
  });

  constructor() {
    effect(() => {
      const resource = this.resource();
      const id = this.resourceId();
      untracked(() => this.load(resource, id));
    });
  }

  protected localeLabelKey(locale: string): string {
    return `common.locale.${locale.replace('-', '_')}`;
  }

  protected fieldId(locale: string, field: string): string {
    return `translatable-${locale}-${field}`;
  }

  protected isLong(field: string): boolean {
    return LONG_FIELDS.has(field);
  }

  protected valueOf(locale: string, field: string): string {
    return this.drafts()[locale]?.[field] ?? '';
  }

  protected setValue(locale: string, field: string, value: string): void {
    this.drafts.update((drafts) => ({ ...drafts, [locale]: { ...(drafts[locale] ?? {}), [field]: value } }));
    this.dirty.set(true);
  }

  /** Completeness of one locale from the current drafts. */
  protected localeProgress(locale: string): { filled: number; total: number; percent: number } {
    const fields = this.data()?.fields ?? [];
    const filled = fields.filter((field) => this.valueOf(locale, field).trim() !== '').length;
    return { filled, total: fields.length, percent: fields.length === 0 ? 0 : Math.round((filled / fields.length) * 100) };
  }

  protected save(): void {
    const data = this.data();
    if (!data) {
      return;
    }
    this.saving.set(true);
    this.api.updateResourceTranslations(this.resource(), this.resourceId(), this.payload(data)).subscribe({
      next: (res) => {
        this.apply(res.data);
        this.saving.set(false);
        this.message.success(this.i18n.translate('translatable.saved'));
        this.saved.emit(res.data);
      },
      error: () => this.saving.set(false),
    });
  }

  private payload(data: ResourceTranslations): Record<string, Record<string, string | null>> {
    const drafts = this.drafts();
    const payload: Record<string, Record<string, string | null>> = {};
    for (const locale of data.locales) {
      payload[locale.locale] = Object.fromEntries(
        data.fields.map((field) => [field, (drafts[locale.locale]?.[field] ?? '').trim() || null]),
      );
    }
    return payload;
  }

  private load(resource: TranslatableResourceSlug, id: string): void {
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.error.set(false);
    this.api.getResourceTranslations(resource, id).subscribe({
      next: (res) => {
        this.apply(res.data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  private apply(data: ResourceTranslations): void {
    this.data.set(data);
    this.drafts.set(
      Object.fromEntries(
        data.locales.map((locale) => [
          locale.locale,
          Object.fromEntries(data.fields.map((field) => [field, locale.values[field] ?? ''])),
        ]),
      ),
    );
    this.dirty.set(false);
  }
}
