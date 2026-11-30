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
import {
  BE_GENETIC_LINES,
  BE_HIVE_ORIGINS,
  BE_HIVE_STATUSES,
  BE_HIVE_TYPES,
  BE_QUEEN_STATUSES,
  BeHive,
  PermissionsService,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { BEEKEEPING_STYLES } from './beekeeping.styles';
import { BeekeepingStore } from './beekeeping.store';
import {
  BEEKEEPING_MODULE,
  BeOutcome,
  EMPTY_HIVE_FORM,
  hiveFormOf,
  HiveFormValue,
  hivePayloadOf,
  isHiveFormValid,
  QUEEN_COLOR_HEX,
  queenColorForYear,
} from './beekeeping.util';

/**
 * Create or edit a hive or nucleus: type, origin, status, the queen (year with the automatic marking colour, clipped wing,
 * genetic line, breeder, pedigree) and the colony figures. Raising the supers of a hive inside a varroa withdrawal is refused
 * by the API; the lock is shown here.
 */
@Component({
  selector: 'app-bee-hive-drawer',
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
      [nzWidth]="680"
      [nzTitle]="
        (hive() ? 'beekeeping.hive.formTitleEdit' : 'beekeeping.hive.formTitleNew') | translate
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (hive()?.withdrawal_lock; as lock) {
          <nz-alert
            class="feedback"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'beekeeping.hive.lockedTitle' | translate"
            [nzDescription]="
              'beekeeping.hive.lockedBody'
                | translate
                  : {
                      until: lock.until,
                      product: ('beekeeping.treatmentProduct.' + lock.product | translate),
                    }
            "
          ></nz-alert>
        }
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
          <label class="field" for="bee-hv-apiary">
            <span>{{ 'beekeeping.field.apiary' | translate }}</span>
            <nz-select
              nzId="bee-hv-apiary"
              [ngModel]="form().apiary_id"
              (ngModelChange)="patch({ apiary_id: $event })"
            >
              @for (option of store.apiaryOptions(); track option.value) {
                <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bee-hv-code">
            <span>{{ 'beekeeping.field.code' | translate }}</span>
            <input
              nz-input
              id="bee-hv-code"
              [ngModel]="form().code"
              (ngModelChange)="patch({ code: $event })"
            />
          </label>
          <label class="field" for="bee-hv-type">
            <span>{{ 'beekeeping.field.hiveType' | translate }}</span>
            <nz-select
              nzId="bee-hv-type"
              [ngModel]="form().hive_type"
              (ngModelChange)="patch({ hive_type: $event })"
            >
              @for (type of hiveTypes; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'beekeeping.hiveType.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bee-hv-origin">
            <span>{{ 'beekeeping.field.origin' | translate }}</span>
            <nz-select
              nzId="bee-hv-origin"
              [ngModel]="form().origin"
              (ngModelChange)="patch({ origin: $event })"
            >
              @for (origin of origins; track origin) {
                <nz-option
                  [nzValue]="origin"
                  [nzLabel]="'beekeeping.hiveOrigin.' + origin | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bee-hv-status">
            <span>{{ 'beekeeping.field.status' | translate }}</span>
            <nz-select
              nzId="bee-hv-status"
              [ngModel]="form().status"
              (ngModelChange)="patch({ status: $event })"
            >
              @for (status of statuses; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="'beekeeping.hiveStatus.' + status | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bee-hv-installed">
            <span>{{ 'beekeeping.field.installedOn' | translate }}</span>
            <input
              nz-input
              id="bee-hv-installed"
              type="date"
              [ngModel]="form().installed_on"
              (ngModelChange)="patch({ installed_on: $event })"
            />
          </label>
        </div>

        <h4 class="section">{{ 'beekeeping.hive.queenSection' | translate }}</h4>
        <div class="grid">
          <label class="field" for="bee-hv-queen-year">
            <span>
              {{ 'beekeeping.field.queenYear' | translate }}
              @if (markingColor(); as color) {
                <i class="queen-dot" [style.background]="colorHex(color)"></i
                >{{ 'beekeeping.queenColor.' + color | translate }}
              }
            </span>
            <nz-input-number
              id="bee-hv-queen-year"
              [nzMin]="2000"
              [nzMax]="2100"
              [ngModel]="form().queen_year"
              (ngModelChange)="patch({ queen_year: $event })"
            />
          </label>
          <label class="field" for="bee-hv-queen-status">
            <span>{{ 'beekeeping.field.queenStatus' | translate }}</span>
            <nz-select
              nzId="bee-hv-queen-status"
              [ngModel]="form().queen_status"
              (ngModelChange)="patch({ queen_status: $event })"
            >
              @for (status of queenStatuses; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="'beekeeping.queenStatus.' + status | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bee-hv-line">
            <span>{{ 'beekeeping.field.geneticLine' | translate }}</span>
            <nz-select
              nzId="bee-hv-line"
              nzAllowClear
              [ngModel]="form().queen_genetic_line"
              (ngModelChange)="patch({ queen_genetic_line: $event ?? null })"
            >
              @for (line of lines; track line) {
                <nz-option
                  [nzValue]="line"
                  [nzLabel]="'beekeeping.geneticLine.' + line | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bee-hv-breeder">
            <span>{{ 'beekeeping.field.queenBreeder' | translate }}</span>
            <input
              nz-input
              id="bee-hv-breeder"
              [ngModel]="form().queen_breeder"
              (ngModelChange)="patch({ queen_breeder: $event })"
            />
          </label>
          <label class="field" for="bee-hv-pedigree">
            <span>{{ 'beekeeping.field.pedigree' | translate }}</span>
            <input
              nz-input
              id="bee-hv-pedigree"
              [ngModel]="form().queen_pedigree_ref"
              (ngModelChange)="patch({ queen_pedigree_ref: $event })"
            />
          </label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            nz-checkbox
            [ngModel]="form().queen_clipped"
            (ngModelChange)="patch({ queen_clipped: $event })"
            >{{ 'beekeeping.field.clipped' | translate }}</label
          >
        </div>

        <h4 class="section">{{ 'beekeeping.hive.colonySection' | translate }}</h4>
        <div class="grid">
          <label class="field" for="bee-hv-brood">
            <span>{{ 'beekeeping.field.broodFrames' | translate }}</span>
            <nz-input-number
              id="bee-hv-brood"
              [nzMin]="0"
              [nzMax]="40"
              [ngModel]="form().brood_frames"
              (ngModelChange)="patch({ brood_frames: $event ?? 0 })"
            />
          </label>
          <label class="field" for="bee-hv-stores">
            <span>{{ 'beekeeping.field.storeFrames' | translate }}</span>
            <nz-input-number
              id="bee-hv-stores"
              [nzMin]="0"
              [nzMax]="40"
              [ngModel]="form().store_frames"
              (ngModelChange)="patch({ store_frames: $event ?? 0 })"
            />
          </label>
          <label class="field" for="bee-hv-supers">
            <span>{{ 'beekeeping.field.supers' | translate }}</span>
            <nz-input-number
              id="bee-hv-supers"
              [nzMin]="0"
              [nzMax]="12"
              [ngModel]="form().supers_count"
              (ngModelChange)="patch({ supers_count: $event ?? 0 })"
            />
          </label>
          <label class="field" for="bee-hv-strength">
            <span>{{ 'beekeeping.field.strength' | translate }}</span>
            <nz-input-number
              id="bee-hv-strength"
              [nzMin]="1"
              [nzMax]="5"
              [ngModel]="form().strength_score"
              (ngModelChange)="patch({ strength_score: $event ?? 3 })"
            />
          </label>
          <label class="field" for="bee-hv-temperament">
            <span>{{ 'beekeeping.field.temperament' | translate }}</span>
            <input
              nz-input
              id="bee-hv-temperament"
              [ngModel]="form().temperament"
              (ngModelChange)="patch({ temperament: $event })"
            />
          </label>
          <label class="field wide" for="bee-hv-notes">
            <span>{{ 'beekeeping.field.notes' | translate }}</span>
            <textarea
              nz-input
              id="bee-hv-notes"
              rows="2"
              [ngModel]="form().notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </label>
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
            @if (hive(); as current) {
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
export class HiveDrawerComponent {
  readonly visible = input(false);
  readonly hive = input<BeHive | null>(null);
  readonly defaultApiaryId = input<string | null>(null);
  readonly closed = output<void>();

  readonly store = inject(BeekeepingStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  readonly canWrite = inject(PermissionsService).canWrite(BEEKEEPING_MODULE);

  readonly hiveTypes = BE_HIVE_TYPES;
  readonly origins = BE_HIVE_ORIGINS;
  readonly statuses = BE_HIVE_STATUSES;
  readonly queenStatuses = BE_QUEEN_STATUSES;
  readonly lines = BE_GENETIC_LINES;

  readonly form = signal<HiveFormValue>({ ...EMPTY_HIVE_FORM });
  readonly error = signal<BeOutcome | null>(null);
  readonly valid = computed(() => isHiveFormValid(this.form()));
  /** The marking colour the API derives from the year of the queen. */
  readonly markingColor = computed(() => {
    const year = this.form().queen_year;
    return year === null ? null : queenColorForYear(year);
  });

  constructor() {
    effect(() => {
      const visible = this.visible();
      const hive = this.hive();
      const apiaryId = this.defaultApiaryId();
      untracked(() => {
        if (visible) {
          this.error.set(null);
          this.form.set(hive ? hiveFormOf(hive) : { ...EMPTY_HIVE_FORM, apiary_id: apiaryId });
        }
      });
    });
  }

  colorHex(color: keyof typeof QUEEN_COLOR_HEX): string {
    return QUEEN_COLOR_HEX[color];
  }

  patch(change: Partial<HiveFormValue>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  async save(): Promise<void> {
    if (!this.valid()) {
      return;
    }
    const result = await this.store.saveHive(this.hive()?.id ?? null, hivePayloadOf(this.form()));
    if (result.ok) {
      this.message.success(this.i18n.instant('beekeeping.message.saved'));
      this.closed.emit();
    } else {
      this.error.set(result);
    }
  }

  async remove(id: string): Promise<void> {
    const result = await this.store.deleteHive(id);
    if (result.ok) {
      this.message.success(this.i18n.instant('beekeeping.message.deleted'));
      this.closed.emit();
    } else {
      this.error.set(result);
    }
  }
}
