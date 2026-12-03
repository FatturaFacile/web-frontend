import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { PackagingOptionsStore, PackagingProfileStore } from './packaging.stores';
import { enumKey, isHabitualExporter, isProfileValid } from './packaging.util';

/**
 * Environmental profile of a customer or supplier: CONAI status (standard user, producer / first assignee, habitual exporter Mod. 6.5 with the plafond,
 * small trader, exempt) and how the contribution is shown on the documents (itemized or legend).
 */
@Component({
  selector: 'app-pkg-partner-profile',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    TranslatePipe,
  ],
  providers: [PackagingProfileStore],
  styleUrl: './packaging.scss',
  template: `
    <nz-spin [nzSpinning]="store.loading()">
      @if (store.error(); as error) {
        <nz-alert
          class="feedback"
          data-test="load-error"
          nzType="error"
          nzShowIcon
          [nzMessage]="error.detail ?? ('PKG.UI.load_error' | translate)"
        ></nz-alert>
      }
      <div class="form-grid">
        <div class="field">
          <label for="pkg-profile-status">{{ 'PKG.UI.f_conai_status' | translate }}</label>
          <nz-select
            nzId="pkg-profile-status"
            data-test="profile-status"
            [nzDisabled]="!canWrite()"
            [ngModel]="store.form().conai_status"
            (ngModelChange)="store.patchForm({ conai_status: $event ?? null })"
          >
            @for (status of statuses(); track status) {
              <nz-option [nzValue]="status" [nzLabel]="statusKey(status) | translate"></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="pkg-profile-display">{{ 'PKG.UI.f_display_mode' | translate }}</label>
          <nz-select
            nzAllowClear
            nzId="pkg-profile-display"
            data-test="profile-display"
            [nzDisabled]="!canWrite()"
            [ngModel]="store.form().display_mode"
            (ngModelChange)="store.patchForm({ display_mode: $event ?? null })"
          >
            @for (mode of displayModes(); track mode) {
              <nz-option [nzValue]="mode" [nzLabel]="displayKey(mode) | translate"></nz-option>
            }
          </nz-select>
        </div>
        @if (exporter()) {
          <div class="field" data-test="exporter-fields">
            <label for="pkg-profile-plafond">{{ 'PKG.UI.f_plafond' | translate }}</label>
            <nz-input-number
              nzId="pkg-profile-plafond"
              data-test="profile-plafond"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="1"
              [nzDisabled]="!canWrite()"
              [ngModel]="store.form().exemption_plafond_percentage"
              (ngModelChange)="store.patchForm({ exemption_plafond_percentage: $event })"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="pkg-profile-protocol">{{ 'PKG.UI.f_protocol' | translate }}</label>
            <input
              nz-input
              id="pkg-profile-protocol"
              maxlength="64"
              [disabled]="!canWrite()"
              [ngModel]="store.form().exemption_protocol_reference"
              (ngModelChange)="store.patchForm({ exemption_protocol_reference: $event })"
            />
          </div>
          <div class="field">
            <label for="pkg-profile-valid">{{ 'PKG.UI.f_valid_until' | translate }}</label>
            <nz-date-picker
              nzId="pkg-profile-valid"
              [nzDisabled]="!canWrite()"
              [ngModel]="store.form().exemption_valid_until"
              (ngModelChange)="store.patchForm({ exemption_valid_until: $event })"
            ></nz-date-picker>
          </div>
        }
      </div>
      @if (canWrite()) {
        <div class="drawer-actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="save-profile"
            [nzLoading]="store.saving()"
            [disabled]="!valid()"
            (click)="save()"
          >
            {{ 'PKG.UI.save' | translate }}
          </button>
        </div>
      }
    </nz-spin>
  `,
})
export class PkgPartnerProfileComponent {
  protected readonly store = inject(PackagingProfileStore);
  private readonly options = inject(PackagingOptionsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly contactId = input.required<string>();
  readonly canWrite = input<boolean>(true);

  protected readonly statuses = computed(() => this.options.options()?.conaiStatuses ?? []);
  protected readonly displayModes = computed(() => this.options.options()?.displayModes ?? []);
  protected readonly exporter = computed(() => isHabitualExporter(this.store.form().conai_status));
  protected readonly valid = computed(() => isProfileValid(this.store.form()));
  protected readonly statusKey = (value: string): string => enumKey('CONAI_STATUS', value);
  protected readonly displayKey = (value: string): string => enumKey('DISPLAY', value);

  constructor() {
    void this.options.load();
    effect(() => {
      const id = this.contactId();
      untracked(() => void this.store.load(id));
    });
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.save();
    if (outcome.ok) {
      this.message.success(this.i18n.translate('PKG.UI.saved'));
    } else {
      this.message.error(outcome.problem?.detail ?? this.i18n.translate('PKG.UI.save_error'));
    }
  }
}
