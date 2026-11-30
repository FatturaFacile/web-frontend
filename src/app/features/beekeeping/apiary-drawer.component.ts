import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { BE_COUNTRIES, BeApiary, PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { BEEKEEPING_STYLES } from './beekeeping.styles';
import { BeekeepingStore } from './beekeeping.store';
import {
  apiaryFormOf,
  apiaryPayloadOf,
  ApiaryFormValue,
  BEEKEEPING_MODULE,
  BeOutcome,
  EMPTY_APIARY_FORM,
  isApiaryFormValid,
} from './beekeeping.util';

/** Create or edit an apiary: registry code (BDA / TVD), type, GPS position, altitude, foraging radius and the flora notes. */
@Component({
  selector: 'app-bee-apiary-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
  ],
  styles: [BEEKEEPING_STYLES],
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="640"
      [nzTitle]="
        (apiary() ? 'beekeeping.apiary.formTitleEdit' : 'beekeeping.apiary.formTitleNew')
          | translate
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (error(); as failure) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="failure.errorKey ?? '' | translate: failure.context"
            [nzDescription]="failure.detail ?? ''"
          ></nz-alert>
        }
        <div class="grid">
          <label class="field" for="bee-ap-code">
            <span>{{ 'beekeeping.field.code' | translate }}</span>
            <input
              nz-input
              id="bee-ap-code"
              [ngModel]="form().code"
              (ngModelChange)="patch({ code: $event })"
            />
          </label>
          <label class="field" for="bee-ap-name">
            <span>{{ 'beekeeping.field.name' | translate }}</span>
            <input
              nz-input
              id="bee-ap-name"
              [ngModel]="form().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field" for="bee-ap-country">
            <span>{{ 'beekeeping.field.country' | translate }}</span>
            <nz-select
              nzId="bee-ap-country"
              [ngModel]="form().country"
              (ngModelChange)="patch({ country: $event })"
            >
              @for (country of countries; track country) {
                <nz-option
                  [nzValue]="country"
                  [nzLabel]="'beekeeping.country.' + country | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bee-ap-registry">
            <span>{{
              (form().country === 'CH'
                ? 'beekeeping.field.registryCodeCh'
                : 'beekeeping.field.registryCodeIt'
              ) | translate
            }}</span>
            <input
              nz-input
              id="bee-ap-registry"
              [ngModel]="form().registry_code"
              (ngModelChange)="patch({ registry_code: $event })"
            />
          </label>
          <label class="field" for="bee-ap-type">
            <span>{{ 'beekeeping.field.apiaryType' | translate }}</span>
            <nz-select
              nzId="bee-ap-type"
              [ngModel]="form().apiary_type"
              (ngModelChange)="patch({ apiary_type: $event })"
            >
              <nz-option
                nzValue="stationary"
                [nzLabel]="'beekeeping.apiaryType.stationary' | translate"
              ></nz-option>
              <nz-option
                nzValue="nomadic"
                [nzLabel]="'beekeeping.apiaryType.nomadic' | translate"
              ></nz-option>
            </nz-select>
          </label>
          <label class="field" for="bee-ap-municipality">
            <span>{{ 'beekeeping.field.municipality' | translate }}</span>
            <input
              nz-input
              id="bee-ap-municipality"
              [ngModel]="form().municipality"
              (ngModelChange)="patch({ municipality: $event })"
            />
          </label>
          <label class="field" for="bee-ap-province">
            <span>{{
              (form().country === 'CH' ? 'beekeeping.field.canton' : 'beekeeping.field.province')
                | translate
            }}</span>
            <input
              nz-input
              id="bee-ap-province"
              maxlength="4"
              [ngModel]="form().province_canton"
              (ngModelChange)="patch({ province_canton: $event })"
            />
          </label>
          <label class="field" for="bee-ap-lat">
            <span>{{ 'beekeeping.field.latitude' | translate }}</span>
            <nz-input-number
              id="bee-ap-lat"
              [nzMin]="-90"
              [nzMax]="90"
              [nzStep]="0.0001"
              [nzPrecision]="6"
              [ngModel]="form().latitude"
              (ngModelChange)="patch({ latitude: $event })"
            />
          </label>
          <label class="field" for="bee-ap-lon">
            <span>{{ 'beekeeping.field.longitude' | translate }}</span>
            <nz-input-number
              id="bee-ap-lon"
              [nzMin]="-180"
              [nzMax]="180"
              [nzStep]="0.0001"
              [nzPrecision]="6"
              [ngModel]="form().longitude"
              (ngModelChange)="patch({ longitude: $event })"
            />
          </label>
          <label class="field" for="bee-ap-alt">
            <span>{{ 'beekeeping.field.altitude' | translate }}</span>
            <nz-input-number
              id="bee-ap-alt"
              [nzMin]="-100"
              [nzMax]="5000"
              [ngModel]="form().altitude_m"
              (ngModelChange)="patch({ altitude_m: $event })"
            />
          </label>
          <label class="field" for="bee-ap-radius">
            <span>{{ 'beekeeping.field.foragingRadius' | translate }}</span>
            <nz-input-number
              id="bee-ap-radius"
              [nzMin]="100"
              [nzMax]="10000"
              [nzStep]="100"
              [ngModel]="form().foraging_radius_m"
              (ngModelChange)="patch({ foraging_radius_m: $event ?? 3000 })"
            />
          </label>
          <label class="field wide" for="bee-ap-flora">
            <span>{{ 'beekeeping.field.flora' | translate }}</span>
            <textarea
              nz-input
              id="bee-ap-flora"
              rows="2"
              [ngModel]="form().flora_notes"
              (ngModelChange)="patch({ flora_notes: $event })"
            ></textarea>
          </label>
          <label class="field wide" for="bee-ap-blooming">
            <span>{{ 'beekeeping.field.bloomingCalendar' | translate }}</span>
            <textarea
              nz-input
              id="bee-ap-blooming"
              rows="2"
              [ngModel]="form().blooming_calendar"
              (ngModelChange)="patch({ blooming_calendar: $event })"
            ></textarea>
          </label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            nz-checkbox
            [ngModel]="form().is_active"
            (ngModelChange)="patch({ is_active: $event })"
            >{{ 'beekeeping.field.active' | translate }}</label
          >
        </div>
        @if (canWrite) {
          <div class="actions">
            <button
              nz-button
              nzType="primary"
              type="button"
              [disabled]="!valid() || store.saving()"
              [nzLoading]="store.saving()"
              (click)="save()"
            >
              {{ 'beekeeping.action.save' | translate }}
            </button>
            @if (apiary(); as current) {
              <button
                nz-button
                nzDanger
                type="button"
                nz-popconfirm
                [nzPopconfirmTitle]="'beekeeping.action.confirmDelete' | translate"
                (nzOnConfirm)="remove(current.id)"
              >
                {{ 'beekeeping.action.delete' | translate }}
              </button>
            }
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class ApiaryDrawerComponent {
  readonly visible = input(false);
  readonly apiary = input<BeApiary | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  readonly store = inject(BeekeepingStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  readonly canWrite = inject(PermissionsService).canWrite(BEEKEEPING_MODULE);
  readonly countries = BE_COUNTRIES;

  readonly form = signal<ApiaryFormValue>({ ...EMPTY_APIARY_FORM });
  readonly error = signal<BeOutcome | null>(null);
  readonly valid = computed(() => isApiaryFormValid(this.form()));

  constructor() {
    effect(() => {
      const visible = this.visible();
      const apiary = this.apiary();
      untracked(() => {
        if (visible) {
          this.error.set(null);
          this.form.set(apiary ? apiaryFormOf(apiary) : { ...EMPTY_APIARY_FORM });
        }
      });
    });
  }

  patch(change: Partial<ApiaryFormValue>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  async save(): Promise<void> {
    if (!this.valid()) {
      return;
    }
    const result = await this.store.saveApiary(
      this.apiary()?.id ?? null,
      apiaryPayloadOf(this.form()),
    );
    if (result.ok) {
      this.message.success(this.i18n.instant('beekeeping.message.saved'));
      this.saved.emit();
      this.closed.emit();
    } else {
      this.error.set(result);
    }
  }

  async remove(id: string): Promise<void> {
    const result = await this.store.deleteApiary(id);
    if (result.ok) {
      this.message.success(this.i18n.instant('beekeeping.message.deleted'));
      this.saved.emit();
      this.closed.emit();
    } else {
      this.error.set(result);
    }
  }
}
