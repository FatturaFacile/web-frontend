import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  CreateFiscalRulePayload,
  FiscalRule,
  PermissionsService,
  TranslateService,
  UpdateFiscalRulePayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FISCAL_ENGINE_MODULE, FiscalEngineStore } from './fiscal-engine.store';

/** Effective-dated fiscal rules management: global statutory rules are read-only, company rules support full CRUD. */
@Component({
  selector: 'app-fiscal-rules',
  styleUrl: './fiscal-engine.scss',
  providers: [FiscalEngineStore],
  imports: [
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'FISCAL_ENGINE.RULES.TITLE' | translate"
      [subtitle]="'FISCAL_ENGINE.RULES.SUBTITLE' | translate"
    >
      <ng-container ngProjectAs="[header-actions]">
        <a nz-button routerLink="/fiscal-engine">
          {{ 'NAV.FISCAL_ENGINE' | translate }}
        </a>
        @if (canWrite()) {
          <button nz-button nzType="primary" (click)="openCreateModal()">
            {{ 'FISCAL_ENGINE.RULES.ACTIONS.CREATE' | translate }}
          </button>
        }
      </ng-container>
    </app-page-header>

    @if (store.error(); as errorKey) {
      <nz-alert
        class="fiscal-alert"
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="errorKey | translate"
        (nzOnClose)="store.clearError()"
      />
    }

    <nz-card>
      <div class="fiscal-filters">
        <div class="fiscal-field">
          <label for="fr-filter-country">{{ 'FISCAL_ENGINE.FIELDS.COUNTRY' | translate }}</label>
          <input
            id="fr-filter-country"
            nz-input
            type="text"
            [ngModel]="filterCountry()"
            (ngModelChange)="filterCountry.set($event)"
            placeholder="CH / IT"
          />
        </div>
        <div class="fiscal-field">
          <label for="fr-filter-type">{{ 'FISCAL_ENGINE.FIELDS.RULE_TYPE' | translate }}</label>
          <input
            id="fr-filter-type"
            nz-input
            type="text"
            [ngModel]="filterRuleType()"
            (ngModelChange)="filterRuleType.set($event)"
          />
        </div>
        <div class="fiscal-field">
          <label for="fr-filter-code">{{ 'FISCAL_ENGINE.FIELDS.RULE_CODE' | translate }}</label>
          <input
            id="fr-filter-code"
            nz-input
            type="text"
            [ngModel]="filterCode()"
            (ngModelChange)="filterCode.set($event)"
          />
        </div>
        <div class="fiscal-field">
          <label for="fr-filter-on">{{ 'FISCAL_ENGINE.FIELDS.SUPPLY_DATE' | translate }}</label>
          <input
            id="fr-filter-on"
            nz-input
            type="date"
            [ngModel]="filterOn()"
            (ngModelChange)="filterOn.set($event)"
          />
        </div>
        <button nz-button nzType="primary" [nzLoading]="store.loading()" (click)="applyFilters()">
          {{ 'FISCAL_ENGINE.ACTIONS.FILTER' | translate }}
        </button>
        <button nz-button (click)="resetFilters()">
          {{ 'FISCAL_ENGINE.ACTIONS.RESET' | translate }}
        </button>
      </div>

      <nz-table
        [nzData]="store.rules()"
        [nzLoading]="store.loading()"
        [nzTotal]="store.totalRules()"
        [nzPageIndex]="store.page()"
        [nzPageSize]="store.pageSize()"
        [nzFrontPagination]="false"
        (nzPageIndexChange)="onPageChange($event)"
        nzSize="middle"
      >
        <thead>
          <tr>
            <th>{{ 'FISCAL_ENGINE.RULES.COLUMNS.SCOPE' | translate }}</th>
            <th>{{ 'FISCAL_ENGINE.FIELDS.COUNTRY' | translate }}</th>
            <th>{{ 'FISCAL_ENGINE.FIELDS.RULE_TYPE' | translate }}</th>
            <th>{{ 'FISCAL_ENGINE.FIELDS.RULE_CODE' | translate }}</th>
            <th>{{ 'FISCAL_ENGINE.RULES.COLUMNS.VALUE' | translate }}</th>
            <th>{{ 'FISCAL_ENGINE.RULES.COLUMNS.VALID_FROM' | translate }}</th>
            <th>{{ 'FISCAL_ENGINE.RULES.COLUMNS.VALID_TO' | translate }}</th>
            <th>{{ 'FISCAL_ENGINE.RULES.COLUMNS.ACTIVE' | translate }}</th>
            <th>{{ 'FISCAL_ENGINE.RULES.COLUMNS.ACTIONS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (rule of store.rules(); track rule.id) {
            <tr>
              <td>
                <nz-tag [nzColor]="rule.scope === 'global' ? 'blue' : 'purple'">
                  {{ rule.scope }}
                </nz-tag>
              </td>
              <td>{{ rule.country }}</td>
              <td>{{ rule.rule_type }}</td>
              <td>{{ rule.code }}</td>
              <td>{{ rule.value_decimal ?? '-' }}</td>
              <td>{{ rule.valid_from }}</td>
              <td>{{ rule.valid_to ?? '-' }}</td>
              <td>
                <nz-tag [nzColor]="rule.is_active ? 'green' : 'default'">
                  {{ (rule.is_active ? 'FISCAL_ENGINE.COMMON.YES' : 'FISCAL_ENGINE.COMMON.NO') | translate }}
                </nz-tag>
              </td>
              <td>
                @if (canWrite() && rule.scope === 'company') {
                  <div class="fiscal-actions">
                    <button nz-button nzType="link" nzSize="small" (click)="openEditModal(rule)">
                      {{ 'FISCAL_ENGINE.ACTIONS.EDIT' | translate }}
                    </button>
                    <button
                      nz-button
                      nzType="link"
                      nzDanger
                      nzSize="small"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'FISCAL_ENGINE.RULES.CONFIRM_DELETE' | translate"
                      (nzOnConfirm)="deleteRule(rule.id)"
                    >
                      {{ 'FISCAL_ENGINE.ACTIONS.DELETE' | translate }}
                    </button>
                  </div>
                } @else {
                  <span>{{ 'FISCAL_ENGINE.RULES.READ_ONLY' | translate }}</span>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      @if (!store.loading() && store.rules().length === 0) {
        <nz-empty [nzNotFoundContent]="'FISCAL_ENGINE.EMPTY.RULES' | translate" />
      }
    </nz-card>

    <nz-modal
      [nzVisible]="modalVisible()"
      [nzTitle]="
        (editingRuleId() ? 'FISCAL_ENGINE.RULES.EDIT_TITLE' : 'FISCAL_ENGINE.RULES.CREATE_TITLE')
          | translate
      "
      [nzOkLoading]="store.saving()"
      (nzOnCancel)="closeModal()"
      (nzOnOk)="saveRule()"
    >
      <ng-container *nzModalContent>
        <div class="fiscal-modal-form">
          @if (!editingRuleId()) {
            <div class="fiscal-field">
              <label for="fr-country">{{ 'FISCAL_ENGINE.FIELDS.COUNTRY' | translate }}</label>
              <input
                id="fr-country"
                nz-input
                type="text"
                [ngModel]="formCountry()"
                (ngModelChange)="formCountry.set($event)"
              />
            </div>
            <div class="fiscal-field">
              <label for="fr-type">{{ 'FISCAL_ENGINE.FIELDS.RULE_TYPE' | translate }}</label>
              <input
                id="fr-type"
                nz-input
                type="text"
                [ngModel]="formRuleType()"
                (ngModelChange)="formRuleType.set($event)"
              />
            </div>
            <div class="fiscal-field">
              <label for="fr-code">{{ 'FISCAL_ENGINE.FIELDS.RULE_CODE' | translate }}</label>
              <input
                id="fr-code"
                nz-input
                type="text"
                [ngModel]="formCode()"
                (ngModelChange)="formCode.set($event)"
              />
            </div>
          }

          <div class="fiscal-field">
            <label for="fr-value">{{ 'FISCAL_ENGINE.RULES.COLUMNS.VALUE' | translate }}</label>
            <input
              id="fr-value"
              nz-input
              type="text"
              [ngModel]="formValueDecimal()"
              (ngModelChange)="formValueDecimal.set($event)"
            />
          </div>

          <div class="fiscal-field">
            <label for="fr-valid-from">{{ 'FISCAL_ENGINE.RULES.COLUMNS.VALID_FROM' | translate }}</label>
            <input
              id="fr-valid-from"
              nz-input
              type="date"
              [ngModel]="formValidFrom()"
              (ngModelChange)="formValidFrom.set($event)"
            />
          </div>

          <div class="fiscal-field">
            <label for="fr-valid-to">{{ 'FISCAL_ENGINE.RULES.COLUMNS.VALID_TO' | translate }}</label>
            <input
              id="fr-valid-to"
              nz-input
              type="date"
              [ngModel]="formValidTo()"
              (ngModelChange)="formValidTo.set($event)"
            />
          </div>

          <div class="fiscal-field">
            <label for="fr-active">{{ 'FISCAL_ENGINE.RULES.COLUMNS.ACTIVE' | translate }}</label>
            <nz-switch
              nzId="fr-active"
              [ngModel]="formIsActive()"
              (ngModelChange)="formIsActive.set($event)"
            />
          </div>

          <div class="fiscal-field">
            <label for="fr-legal">{{ 'FISCAL_ENGINE.RULES.COLUMNS.LEGAL_REFERENCE' | translate }}</label>
            <input
              id="fr-legal"
              nz-input
              type="text"
              [ngModel]="formLegalReference()"
              (ngModelChange)="formLegalReference.set($event)"
            />
          </div>

          <div class="fiscal-field">
            <label for="fr-notes">{{ 'FISCAL_ENGINE.RULES.COLUMNS.NOTES' | translate }}</label>
            <textarea
              id="fr-notes"
              nz-input
              rows="3"
              [ngModel]="formNotes()"
              (ngModelChange)="formNotes.set($event)"
            ></textarea>
          </div>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class FiscalRulesComponent implements OnInit {
  protected readonly store = inject(FiscalEngineStore);
  private readonly permissions = inject(PermissionsService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = computed(() =>
    this.permissions.canWrite(FISCAL_ENGINE_MODULE),
  );

  protected readonly filterCountry = signal('');
  protected readonly filterRuleType = signal('');
  protected readonly filterCode = signal('');
  protected readonly filterOn = signal('');

  protected readonly modalVisible = signal(false);
  protected readonly editingRuleId = signal<string | null>(null);
  protected readonly formCountry = signal('CH');
  protected readonly formRuleType = signal('');
  protected readonly formCode = signal('');
  protected readonly formValueDecimal = signal('');
  protected readonly formValidFrom = signal(new Date().toISOString().slice(0, 10));
  protected readonly formValidTo = signal('');
  protected readonly formIsActive = signal(true);
  protected readonly formLegalReference = signal('');
  protected readonly formNotes = signal('');

  ngOnInit(): void {
    void this.store.loadRules();
  }

  applyFilters(): void {
    void this.store.loadRules({
      country: this.filterCountry().trim() || undefined,
      rule_type: this.filterRuleType().trim() || undefined,
      code: this.filterCode().trim() || undefined,
      on: this.filterOn() || undefined,
      page: 1,
      per_page: this.store.pageSize(),
    });
  }

  resetFilters(): void {
    this.filterCountry.set('');
    this.filterRuleType.set('');
    this.filterCode.set('');
    this.filterOn.set('');
    void this.store.loadRules({ page: 1, per_page: this.store.pageSize() });
  }

  onPageChange(page: number): void {
    void this.store.loadRules({ ...this.store.ruleFilters(), page });
  }

  openCreateModal(): void {
    this.editingRuleId.set(null);
    this.formCountry.set('CH');
    this.formRuleType.set('');
    this.formCode.set('');
    this.formValueDecimal.set('');
    this.formValidFrom.set(new Date().toISOString().slice(0, 10));
    this.formValidTo.set('');
    this.formIsActive.set(true);
    this.formLegalReference.set('');
    this.formNotes.set('');
    this.modalVisible.set(true);
  }

  openEditModal(rule: FiscalRule): void {
    this.editingRuleId.set(rule.id);
    this.formCountry.set(rule.country);
    this.formRuleType.set(rule.rule_type);
    this.formCode.set(rule.code);
    this.formValueDecimal.set(rule.value_decimal ?? '');
    this.formValidFrom.set(rule.valid_from);
    this.formValidTo.set(rule.valid_to ?? '');
    this.formIsActive.set(rule.is_active);
    this.formLegalReference.set(rule.legal_reference ?? '');
    this.formNotes.set(rule.notes ?? '');
    this.modalVisible.set(true);
  }

  closeModal(): void {
    this.modalVisible.set(false);
    this.editingRuleId.set(null);
  }

  async saveRule(): Promise<void> {
    const id = this.editingRuleId();
    if (id) {
      const payload: UpdateFiscalRulePayload = {
        value_decimal: this.formValueDecimal().trim() || null,
        valid_from: this.formValidFrom(),
        valid_to: this.formValidTo() || null,
        is_active: this.formIsActive(),
        legal_reference: this.formLegalReference().trim() || null,
        notes: this.formNotes().trim() || null,
      };
      const ok = await this.store.updateRule(id, payload);
      if (ok) {
        this.message.success(this.i18n.instant('fiscal_engine.messages.updated'));
        this.closeModal();
      }
      return;
    }

    const payload: CreateFiscalRulePayload = {
      country: this.formCountry().trim().toUpperCase(),
      rule_type: this.formRuleType().trim(),
      code: this.formCode().trim(),
      value_decimal: this.formValueDecimal().trim() || null,
      valid_from: this.formValidFrom(),
      valid_to: this.formValidTo() || null,
      is_active: this.formIsActive(),
      legal_reference: this.formLegalReference().trim() || null,
      notes: this.formNotes().trim() || null,
    };
    const ok = await this.store.createRule(payload);
    if (ok) {
      this.message.success(this.i18n.instant('fiscal_engine.messages.created'));
      this.closeModal();
    }
  }

  async deleteRule(id: string): Promise<void> {
    const ok = await this.store.deleteRule(id);
    if (ok) {
      this.message.success(this.i18n.instant('fiscal_engine.messages.deleted'));
    }
  }
}
