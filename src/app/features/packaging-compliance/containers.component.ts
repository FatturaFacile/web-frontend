import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, PermissionsService, PkgContainer } from '@core';
import { AppMoneyPipe, DecimalFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { PkgProductSelectComponent } from './packaging-pickers.component';
import { ContainersStore, PackagingOptionsStore } from './packaging.stores';
import {
  containerFormOf,
  enumKey,
  isContainerValid,
  PACKAGING_MODULE,
  PkgContainerForm,
  PkgProblem,
} from './packaging.util';

/** Master data of the returnable container types (EPAL pallets, kegs, crates, drums): deposit value, billable product and maximum return time. */
@Component({
  selector: 'app-pkg-containers',
  imports: [
    AppMoneyPipe,
    DecimalFormatPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    PkgProductSelectComponent,
    TranslatePipe,
  ],
  providers: [ContainersStore],
  styleUrl: './packaging.scss',
  template: `
    <app-page-header
      [title]="'PKG.UI.containers_page_title' | translate"
      [subtitle]="'PKG.UI.containers_page_hint' | translate"
    >
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          type="button"
          header-actions
          data-test="new-container"
          (click)="openForm(null)"
        >
          {{ 'PKG.UI.new_container' | translate }}
        </button>
      }
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('PKG.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="containers-table"
        [nzData]="store.items()"
        [nzNoResult]="'PKG.UI.empty_containers' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'PKG.UI.f_code' | translate }}</th>
            <th>{{ 'PKG.UI.f_name' | translate }}</th>
            <th>{{ 'PKG.UI.f_container_kind' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.f_deposit_value' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.f_max_return_days' | translate }}</th>
            <th>{{ 'PKG.UI.col_status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (container of store.items(); track container.id) {
            <tr [attr.data-test]="'container-' + container.id">
              <td>{{ container.code }}</td>
              <td>{{ container.name }}</td>
              <td>{{ kindKey(container.container_type) | translate }}</td>
              <td class="numeric">
                {{ container.deposit_unit_value | appMoney: container.currency }}
              </td>
              <td class="numeric">{{ container.max_return_days | appDecimal: 0 }}</td>
              <td>
                <nz-tag [nzColor]="container.is_active ? 'green' : 'default'">
                  {{ (container.is_active ? 'PKG.UI.active' : 'PKG.UI.inactive') | translate }}
                </nz-tag>
              </td>
              <td>
                @if (canWrite) {
                  <div class="row-actions">
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-test="edit"
                      (click)="openForm(container)"
                    >
                      {{ 'PKG.UI.edit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      data-test="delete"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'PKG.UI.delete_confirm' | translate"
                      [nzOkText]="'PKG.UI.delete' | translate"
                      [nzCancelText]="'PKG.UI.cancel' | translate"
                      (nzOnConfirm)="remove(container)"
                    >
                      {{ 'PKG.UI.delete' | translate }}
                    </button>
                  </div>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="formOpen()"
      [nzWidth]="480"
      [nzTitle]="
        (editingId() === null ? 'PKG.UI.new_container' : 'PKG.UI.edit_container') | translate
      "
      (nzOnClose)="formOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (formProblem(); as failure) {
          <nz-alert
            class="feedback"
            data-test="form-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="failure.detail ?? ('PKG.UI.save_error' | translate)"
          ></nz-alert>
        }
        <div class="form-grid">
          <div class="field">
            <label for="pkg-c-code">{{ 'PKG.UI.f_code' | translate }}</label>
            <input
              nz-input
              id="pkg-c-code"
              data-test="form-code"
              maxlength="32"
              [ngModel]="form().code"
              (ngModelChange)="patch({ code: $event })"
            />
          </div>
          <div class="field">
            <label for="pkg-c-kind">{{ 'PKG.UI.f_container_kind' | translate }}</label>
            <nz-select
              nzId="pkg-c-kind"
              data-test="form-kind"
              [ngModel]="form().container_type"
              (ngModelChange)="patch({ container_type: $event ?? null })"
            >
              @for (kind of kinds(); track kind) {
                <nz-option [nzValue]="kind" [nzLabel]="kindKey(kind) | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field wide">
            <label for="pkg-c-name">{{ 'PKG.UI.f_name' | translate }}</label>
            <input
              nz-input
              id="pkg-c-name"
              data-test="form-name"
              maxlength="120"
              [ngModel]="form().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </div>
          <div class="field wide">
            <label for="pkg-c-product">{{ 'PKG.UI.f_billable_product' | translate }}</label>
            <app-pkg-product-select
              inputId="pkg-c-product"
              testId="form-product"
              [value]="form().product_id"
              (valueChange)="patch({ product_id: $event })"
            />
          </div>
          <div class="field">
            <label for="pkg-c-deposit">{{ 'PKG.UI.f_deposit_value' | translate }}</label>
            <nz-input-number
              nzId="pkg-c-deposit"
              data-test="form-deposit"
              [nzMin]="0"
              [nzStep]="1"
              [nzPrecision]="2"
              [ngModel]="form().deposit_unit_value"
              (ngModelChange)="patch({ deposit_unit_value: $event })"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="pkg-c-currency">{{ 'PKG.UI.f_currency' | translate }}</label>
            <input
              nz-input
              id="pkg-c-currency"
              maxlength="3"
              [ngModel]="form().currency"
              (ngModelChange)="patch({ currency: $event })"
            />
          </div>
          <div class="field">
            <label for="pkg-c-days">{{ 'PKG.UI.f_max_return_days' | translate }}</label>
            <nz-input-number
              nzId="pkg-c-days"
              [nzMin]="0"
              [nzStep]="1"
              [ngModel]="form().max_return_days"
              (ngModelChange)="patch({ max_return_days: $event })"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="pkg-c-active">{{ 'PKG.UI.active' | translate }}</label>
            <nz-switch
              nzId="pkg-c-active"
              [ngModel]="form().is_active"
              (ngModelChange)="patch({ is_active: $event })"
            ></nz-switch>
          </div>
        </div>
        <div class="drawer-actions">
          <button nz-button type="button" (click)="formOpen.set(false)">
            {{ 'PKG.UI.cancel' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="form-save"
            [nzLoading]="store.saving()"
            [disabled]="!valid()"
            (click)="save()"
          >
            {{ 'PKG.UI.save' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class ContainersComponent implements OnInit {
  protected readonly store = inject(ContainersStore);
  protected readonly options = inject(PackagingOptionsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly canWrite = inject(PermissionsService).canWrite(PACKAGING_MODULE);

  protected readonly formOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly form = signal<PkgContainerForm>(containerFormOf(null, 'EUR'));
  protected readonly formProblem = signal<PkgProblem | null>(null);

  protected readonly kinds = computed(() => this.options.options()?.containerKinds ?? []);
  protected readonly valid = computed(() => isContainerValid(this.form()));
  protected readonly kindKey = (value: string): string => enumKey('CONTAINER', value);

  ngOnInit(): void {
    void this.options.load();
    void this.store.load();
  }

  protected openForm(container: PkgContainer | null): void {
    this.formProblem.set(null);
    this.editingId.set(container?.id ?? null);
    this.form.set(containerFormOf(container, this.options.currency()));
    this.formOpen.set(true);
  }

  protected patch(changes: Partial<PkgContainerForm>): void {
    this.form.update((current) => ({ ...current, ...changes }));
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.save(this.form(), this.editingId());
    if (outcome.ok) {
      this.formOpen.set(false);
      this.message.success(this.i18n.translate('PKG.UI.saved'));
    } else {
      this.formProblem.set(outcome.problem);
    }
  }

  protected async remove(container: PkgContainer): Promise<void> {
    const outcome = await this.store.remove(container.id);
    if (outcome.ok) {
      this.message.success(this.i18n.translate('PKG.UI.deleted'));
    } else {
      this.message.error(outcome.problem?.detail ?? this.i18n.translate('PKG.UI.save_error'));
    }
  }
}
