import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PdLetterheadProfile, PdLetterheadProfileWrite } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PdLetterheadStore } from './pd.stores';
import { PdFeedbackComponent } from './pd-shared.components';

type TextKey =
  'brand_name' | 'logo_asset_path' | 'secondary_logo_path' | 'iban_chf' | 'iban_eur' | 'qr_iban';

const BLANK: PdLetterheadProfileWrite = {
  brand_name: '',
  logo_asset_path: null,
  secondary_logo_path: null,
  primary_color_hex: '#1f4e79',
  accent_color_hex: '#e07b00',
  iban_chf: null,
  iban_eur: null,
  qr_iban: null,
  is_default: false,
};

/** Multi-brand letterhead profiles: logos, colours and the IBANs the payment parts print. */
@Component({
  selector: 'app-pd-letterheads',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PdLetterheadStore],
  imports: [
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    PdFeedbackComponent,
    TranslatePipe,
  ],
  styleUrl: './print-designer.scss',
  template: `
    <app-page-header
      [title]="'PRINTD.UI.letterhead.title' | translate"
      [subtitle]="'PRINTD.UI.letterhead.subtitle' | translate"
    ></app-page-header>
    <app-pd-feedback [feedback]="store.feedback()"></app-pd-feedback>

    <div class="pd-toolbar">
      <a nz-button routerLink="/print-designer/templates">{{
        'PRINTD.UI.designer.back' | translate
      }}</a>
      <a nz-button routerLink="/print-designer/logos">{{
        'NAV.PRINT_DESIGNER_LOGOS' | translate
      }}</a>
      <div class="pd-spacer"></div>
      <button nz-button nzType="primary" type="button" (click)="create()">
        {{ 'PRINTD.UI.letterhead.new' | translate }}
      </button>
    </div>

    <nz-table
      #table
      [nzData]="store.profiles()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
    >
      <thead>
        <tr>
          <th>{{ 'PRINTD.UI.letterhead.brand' | translate }}</th>
          <th>{{ 'PRINTD.UI.letterhead.ibanChf' | translate }}</th>
          <th>{{ 'PRINTD.UI.letterhead.ibanEur' | translate }}</th>
          <th>{{ 'PRINTD.UI.letterhead.qrIban' | translate }}</th>
          <th>{{ 'PRINTD.UI.list.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (profile of table.data; track profile.id) {
          <tr>
            <td>
              <span class="pd-swatch" [style.background]="profile.primary_color_hex"></span>
              {{ profile.brand_name }}
              @if (profile.is_default) {
                <nz-tag nzColor="blue">{{ 'PRINTD.UI.list.default' | translate }}</nz-tag>
              }
            </td>
            <td>{{ profile.iban_chf }}</td>
            <td>{{ profile.iban_eur }}</td>
            <td>{{ profile.qr_iban }}</td>
            <td>
              <button nz-button nzSize="small" type="button" (click)="edit(profile)">
                {{ 'PRINTD.UI.letterhead.edit' | translate }}
              </button>
              <button
                nz-button
                nzDanger
                nzSize="small"
                type="button"
                nz-popconfirm
                [nzPopconfirmTitle]="'PRINTD.UI.list.confirmDelete' | translate"
                (nzOnConfirm)="store.remove(profile.id)"
              >
                {{ 'PRINTD.UI.list.delete' | translate }}
              </button>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="editing()"
      [nzTitle]="'PRINTD.UI.letterhead.form' | translate"
      [nzOkText]="'PRINTD.UI.common.save' | translate"
      [nzCancelText]="'PRINTD.UI.common.cancel' | translate"
      [nzOkDisabled]="form().brand_name.trim() === ''"
      (nzOnOk)="submit()"
      (nzOnCancel)="editing.set(false)"
    >
      <ng-container *nzModalContent>
        @for (field of textFields; track field.key) {
          <label class="pd-form-row">
            <span>{{ 'PRINTD.UI.letterhead.' + field.label | translate }}</span>
            <input
              nz-input
              [ngModel]="valueOf(field.key)"
              (ngModelChange)="setValue(field.key, $event)"
            />
          </label>
        }
        <div class="pd-grid-2">
          <label class="pd-form-row">
            <span>{{ 'PRINTD.UI.letterhead.primaryColor' | translate }}</span>
            <input
              type="color"
              [ngModel]="form().primary_color_hex"
              (ngModelChange)="setValue('primary_color_hex', $event)"
            />
          </label>
          <label class="pd-form-row">
            <span>{{ 'PRINTD.UI.letterhead.accentColor' | translate }}</span>
            <input
              type="color"
              [ngModel]="form().accent_color_hex"
              (ngModelChange)="setValue('accent_color_hex', $event)"
            />
          </label>
        </div>
        <label class="pd-switch">
          <nz-switch [ngModel]="form().is_default" (ngModelChange)="setDefault($event)"></nz-switch>
          <span>{{ 'PRINTD.UI.inspector.isDefault' | translate }}</span>
        </label>
      </ng-container>
    </nz-modal>
  `,
})
export class LetterheadsComponent implements OnInit {
  protected readonly store = inject(PdLetterheadStore);
  protected readonly editing = signal(false);
  protected readonly form = signal<PdLetterheadProfileWrite>({ ...BLANK });
  private editingId: string | null = null;

  protected readonly textFields = [
    { key: 'brand_name', label: 'brand' },
    { key: 'logo_asset_path', label: 'logo' },
    { key: 'secondary_logo_path', label: 'secondaryLogo' },
    { key: 'iban_chf', label: 'ibanChf' },
    { key: 'iban_eur', label: 'ibanEur' },
    { key: 'qr_iban', label: 'qrIban' },
  ] as const;

  ngOnInit(): void {
    void this.store.load();
  }

  protected create(): void {
    this.editingId = null;
    this.form.set({ ...BLANK });
    this.editing.set(true);
  }

  protected edit(profile: PdLetterheadProfile): void {
    this.editingId = profile.id;
    const { id: _id, ...rest } = profile;
    this.form.set({ ...rest });
    this.editing.set(true);
  }

  protected valueOf(key: TextKey): string {
    return (this.form()[key] as string | null) ?? '';
  }

  protected setValue(key: keyof PdLetterheadProfileWrite, value: string): void {
    this.form.update((current) => ({ ...current, [key]: value === '' ? null : value }));
  }

  protected setDefault(value: boolean): void {
    this.form.update((current) => ({ ...current, is_default: value }));
  }

  protected async submit(): Promise<void> {
    if (await this.store.save(this.editingId, this.form())) {
      this.editing.set(false);
    }
  }
}
