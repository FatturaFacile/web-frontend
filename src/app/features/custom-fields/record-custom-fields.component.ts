import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { firstValueFrom } from 'rxjs';
import { CfEntity, CustomFieldsApiService } from '@core';
import { TranslatePipe } from '@shared';
import { DynamicCustomFieldsComponent } from './dynamic-custom-fields.component';
import { failureOf } from './custom-fields.stores';
import { CfValues, valuesToSave } from './custom-fields.util';

/**
 * Edits the custom fields of one saved record on its own (products and delivery notes, whose own forms are not part of the custom fields module):
 * loads the values of the record, renders the form of the entity and saves them with the records endpoint.
 * Usage: `<app-cf-record-panel entity="product" [recordId]="product.id" [canWrite]="canWrite" />`.
 */
@Component({
  selector: 'app-cf-record-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DynamicCustomFieldsComponent, NzButtonModule, NzSpinModule, TranslatePipe],
  template: `
    <nz-spin [nzSpinning]="loading()">
      <app-dynamic-custom-fields
        [entity]="entity()"
        [(values)]="values"
        [disabled]="!canWrite()"
        [showErrors]="true"
        (validChange)="valid.set($event)"
      />
      @if (canWrite()) {
        <div class="cf-record-actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            [nzLoading]="saving()"
            [disabled]="!valid()"
            (click)="save()"
          >
            {{ 'CUSTOM_FIELDS.UI.save' | translate }}
          </button>
        </div>
      }
    </nz-spin>
  `,
  styles: `
    .cf-record-actions {
      margin-top: 16px;
    }
  `,
})
export class RecordCustomFieldsComponent {
  private readonly api = inject(CustomFieldsApiService);
  private readonly message = inject(NzMessageService);

  readonly entity = input.required<CfEntity>();
  readonly recordId = input.required<string>();
  readonly canWrite = input(true);

  protected readonly values = signal<CfValues>({});
  protected readonly valid = signal(true);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  private stored: CfValues = {};

  constructor() {
    effect(() => {
      void this.load(this.entity(), this.recordId());
    });
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      const response = await firstValueFrom(
        this.api.saveRecordValues(
          this.entity(),
          this.recordId(),
          valuesToSave(this.stored, this.values()),
        ),
      );
      this.stored = { ...response.data.custom_fields };
      this.values.set({ ...this.stored });
      this.message.success(response.message);
    } catch (error) {
      this.message.error(failureOf(error).message ?? '');
    } finally {
      this.saving.set(false);
    }
  }

  private async load(entity: CfEntity, id: string): Promise<void> {
    this.loading.set(true);
    try {
      const response = await firstValueFrom(this.api.getRecordValues(entity, id));
      this.stored = { ...response.data.custom_fields };
      this.values.set({ ...this.stored });
    } catch (error) {
      this.message.error(failureOf(error).message ?? '');
    } finally {
      this.loading.set(false);
    }
  }
}
