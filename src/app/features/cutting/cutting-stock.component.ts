import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CUT_STOCK_KINDS, CutStockKind, CutStockProfile, CutStockProfilePayload } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CuttingStockStore } from './cutting.stores';
import { blankToNull, CutFeedback, feedbackOf, toNumber } from './cutting.util';

/** Editable copy of a stock profile. */
export interface ProfileDraft {
  id: string | null;
  code: string;
  name: string;
  kind: CutStockKind;
  material: string;
  alloy: string;
  thickness_mm: number | null;
  finish: string;
  color: string;
  length_mm: number | null;
  width_mm: number | null;
  unit_cost: number | null;
  available_quantity: number | null;
  is_active: boolean;
}

export function draftOfProfile(profile: CutStockProfile | null): ProfileDraft {
  return {
    id: profile?.id ?? null,
    code: profile?.code ?? '',
    name: profile?.name ?? '',
    kind: profile?.kind ?? 'LINEAR',
    material: profile?.material ?? '',
    alloy: profile?.alloy ?? '',
    thickness_mm: profile?.thickness_mm ?? null,
    finish: profile?.finish ?? '',
    color: profile?.color ?? '',
    length_mm: profile?.length_mm ?? null,
    width_mm: profile?.width_mm ?? null,
    unit_cost: profile?.unit_cost ?? null,
    available_quantity: profile?.available_quantity ?? null,
    is_active: profile?.is_active ?? true,
  };
}

export function profilePayload(draft: ProfileDraft): CutStockProfilePayload {
  return {
    ...(draft.id === null ? { code: draft.code.trim() } : {}),
    name: draft.name.trim(),
    kind: draft.kind,
    material: draft.material.trim(),
    alloy: blankToNull(draft.alloy),
    thickness_mm: draft.thickness_mm === null ? null : toNumber(draft.thickness_mm),
    finish: blankToNull(draft.finish),
    color: blankToNull(draft.color),
    length_mm: toNumber(draft.length_mm),
    width_mm: draft.kind === 'SHEET' ? toNumber(draft.width_mm) : null,
    unit_cost: draft.unit_cost === null ? null : toNumber(draft.unit_cost),
    available_quantity: draft.available_quantity,
    is_active: draft.is_active,
  };
}

export function isProfileValid(draft: ProfileDraft): boolean {
  return (
    (draft.id !== null || draft.code.trim() !== '') &&
    draft.name.trim() !== '' &&
    draft.material.trim() !== '' &&
    toNumber(draft.length_mm) > 0 &&
    (draft.kind !== 'SHEET' || toNumber(draft.width_mm) > 0)
  );
}

/**
 * Commercial stock: the bar / profile lengths and the standard sheet formats (material, alloy, thickness, finish, colour) with their unit
 * cost and available quantity. The solver draws virgin stock from these before it cuts a new bar or sheet.
 */
@Component({
  selector: 'app-cutting-stock',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [CuttingStockStore],
  styleUrl: './cutting.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CUTTING_STOCK' | translate"
      [subtitle]="'CUTTING.UI.stock.subtitle' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-profile"
        (click)="openEdit(null)"
      >
        {{ 'CUTTING.UI.stock.new' | translate }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('CUTTING.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        [nzData]="store.items()"
        [nzShowPagination]="false"
        [nzFrontPagination]="false"
        nzSize="small"
      >
        <thead>
          <tr>
            <th>{{ 'CUTTING.UI.column.code' | translate }}</th>
            <th>{{ 'CUTTING.UI.column.name' | translate }}</th>
            <th>{{ 'CUTTING.UI.field.kind' | translate }}</th>
            <th>{{ 'CUTTING.UI.field.material' | translate }}</th>
            <th>{{ 'CUTTING.UI.column.dimensions' | translate }}</th>
            <th>{{ 'CUTTING.UI.stock.unit_cost' | translate }}</th>
            <th>{{ 'CUTTING.UI.stock.available' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (profile of table.data; track profile.id) {
            <tr data-test="profile-row">
              <td>
                <code>{{ profile.code }}</code>
                @if (!profile.is_active) {
                  <nz-tag>{{ 'CUTTING.UI.stock.inactive' | translate }}</nz-tag>
                }
              </td>
              <td>{{ profile.name }}</td>
              <td>{{ 'CUTTING.V.' + profile.kind | translate }}</td>
              <td>
                {{ profile.material }}
                @if (profile.alloy) {
                  {{ profile.alloy }}
                }
                @if (profile.thickness_mm > 0) {
                  · {{ profile.thickness_mm }} mm
                }
              </td>
              <td>
                {{
                  profile.kind === 'SHEET'
                    ? profile.length_mm + ' × ' + profile.width_mm
                    : profile.length_mm
                }}
                mm
              </td>
              <td>{{ profile.unit_cost | currency: 'EUR' : 'symbol' : '1.2-2' }}</td>
              <td>{{ profile.available_quantity ?? '∞' }}</td>
              <td>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="edit-profile"
                  (click)="openEdit(profile)"
                >
                  {{ 'CUTTING.UI.action.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  data-test="remove-profile"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'CUTTING.UI.confirm.delete' | translate"
                  (nzOnConfirm)="remove(profile)"
                >
                  {{ 'CUTTING.UI.action.delete' | translate }}
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="8" class="hint">{{ 'CUTTING.UI.stock.empty' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="editOpen()"
      [nzTitle]="
        (draft().id === null ? 'CUTTING.UI.stock.new' : 'CUTTING.UI.stock.edit') | translate
      "
      [nzOkText]="'CUTTING.UI.action.save' | translate"
      [nzCancelText]="'CUTTING.UI.action.cancel' | translate"
      [nzOkDisabled]="!valid() || saving()"
      [nzOkLoading]="saving()"
      (nzOnOk)="save()"
      (nzOnCancel)="editOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="cut-prof-code">
            <span>{{ 'CUTTING.UI.column.code' | translate }} *</span>
            <input
              nz-input
              id="cut-prof-code"
              data-test="prof-code"
              [disabled]="draft().id !== null"
              [ngModel]="draft().code"
              (ngModelChange)="patch({ code: $event })"
            />
          </label>
          <label class="field" for="cut-prof-name">
            <span>{{ 'CUTTING.UI.column.name' | translate }} *</span>
            <input
              nz-input
              id="cut-prof-name"
              data-test="prof-name"
              [ngModel]="draft().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field" for="cut-prof-kind">
            <span>{{ 'CUTTING.UI.field.kind' | translate }}</span>
            <nz-select
              nzId="cut-prof-kind"
              [ngModel]="draft().kind"
              (ngModelChange)="patch({ kind: $event })"
            >
              @for (value of kinds; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CUTTING.V.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="cut-prof-material">
            <span>{{ 'CUTTING.UI.field.material' | translate }} *</span>
            <input
              nz-input
              id="cut-prof-material"
              data-test="prof-material"
              [ngModel]="draft().material"
              (ngModelChange)="patch({ material: $event })"
            />
          </label>
          <label class="field" for="cut-prof-alloy">
            <span>{{ 'CUTTING.UI.field.alloy' | translate }}</span>
            <input
              nz-input
              id="cut-prof-alloy"
              [ngModel]="draft().alloy"
              (ngModelChange)="patch({ alloy: $event })"
            />
          </label>
          <label class="field" for="cut-prof-thickness">
            <span>{{ 'CUTTING.UI.field.thickness_mm' | translate }}</span>
            <nz-input-number
              nzId="cut-prof-thickness"
              [nzMin]="0"
              [ngModel]="draft().thickness_mm"
              (ngModelChange)="patch({ thickness_mm: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="cut-prof-length">
            <span>{{ 'CUTTING.UI.field.length_mm' | translate }} *</span>
            <nz-input-number
              nzId="cut-prof-length"
              data-test="prof-length"
              [nzMin]="0"
              [ngModel]="draft().length_mm"
              (ngModelChange)="patch({ length_mm: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="cut-prof-width">
            <span
              >{{ 'CUTTING.UI.field.width_mm' | translate }}
              @if (draft().kind === 'SHEET') {
                *
              }
            </span>
            <nz-input-number
              nzId="cut-prof-width"
              data-test="prof-width"
              [nzMin]="0"
              [nzDisabled]="draft().kind !== 'SHEET'"
              [ngModel]="draft().width_mm"
              (ngModelChange)="patch({ width_mm: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="cut-prof-finish">
            <span>{{ 'CUTTING.UI.field.finish' | translate }}</span>
            <input
              nz-input
              id="cut-prof-finish"
              [ngModel]="draft().finish"
              (ngModelChange)="patch({ finish: $event })"
            />
          </label>
          <label class="field" for="cut-prof-color">
            <span>{{ 'CUTTING.UI.field.color' | translate }}</span>
            <input
              nz-input
              id="cut-prof-color"
              [ngModel]="draft().color"
              (ngModelChange)="patch({ color: $event })"
            />
          </label>
          <label class="field" for="cut-prof-cost">
            <span>{{ 'CUTTING.UI.stock.unit_cost' | translate }}</span>
            <nz-input-number
              nzId="cut-prof-cost"
              [nzMin]="0"
              [ngModel]="draft().unit_cost"
              (ngModelChange)="patch({ unit_cost: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="cut-prof-qty">
            <span>{{ 'CUTTING.UI.stock.available' | translate }}</span>
            <nz-input-number
              nzId="cut-prof-qty"
              [nzMin]="0"
              [nzPrecision]="0"
              [ngModel]="draft().available_quantity"
              (ngModelChange)="patch({ available_quantity: $event })"
            ></nz-input-number>
            <small class="hint">{{ 'CUTTING.UI.stock.unlimited_hint' | translate }}</small>
          </label>
          <div class="switch-row wide">
            <nz-switch
              [ngModel]="draft().is_active"
              (ngModelChange)="patch({ is_active: $event })"
            ></nz-switch>
            <span>{{ 'CUTTING.UI.stock.active' | translate }}</span>
          </div>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class CuttingStockComponent implements OnInit {
  protected readonly store = inject(CuttingStockStore);

  protected readonly kinds = CUT_STOCK_KINDS;
  protected readonly editOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly draft = signal<ProfileDraft>(draftOfProfile(null));
  protected readonly feedback = signal<CutFeedback | null>(null);
  protected readonly dialogError = signal<CutFeedback | null>(null);
  protected readonly valid = computed(() => isProfileValid(this.draft()));

  ngOnInit(): void {
    void this.store.load();
  }

  protected patch(change: Partial<ProfileDraft>): void {
    this.draft.update((current) => ({ ...current, ...change }));
  }

  protected openEdit(profile: CutStockProfile | null): void {
    this.draft.set(draftOfProfile(profile));
    this.dialogError.set(null);
    this.editOpen.set(true);
  }

  protected async save(): Promise<void> {
    const draft = this.draft();
    this.saving.set(true);
    const outcome = await this.store.save(profilePayload(draft), draft.id);
    this.saving.set(false);

    if (!outcome.ok) {
      this.dialogError.set(feedbackOf(outcome, ''));
      return;
    }
    this.editOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'CUTTING.UI.stock.saved'));
  }

  protected async remove(profile: CutStockProfile): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.remove(profile.id), 'CUTTING.UI.stock.deleted'));
  }
}
