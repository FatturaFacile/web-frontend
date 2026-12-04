import { Component, computed, effect, inject, input, OnInit, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ClmContractsApiService } from '@data-access/clm/clm-contracts-api.service';
import {
  ClmClauseTemplate,
  ClmContractCategory,
  ClmCounterpartyType,
  ClmDraftContractRequest,
  ClmGoverningLaw,
  ClmIndexationRule,
  ClmRenewalType,
  computeLastValidCancellationDate,
  hasOnerousArt1341Clauses,
} from '@domain/clm/clm-contract.models';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-clm-contract-drawer',
  templateUrl: './clm-contract-drawer.component.html',
  styleUrl: './clm-contract-drawer.component.scss',
  imports: [
    ReactiveFormsModule,
    NzDrawerModule,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    NzButtonModule,
    NzAlertModule,
    NzTagModule,
    TranslatePipe,
  ],
})
export class ClmContractDrawerComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ClmContractsApiService);

  readonly visible = input<boolean>(false);
  readonly saving = input<boolean>(false);
  readonly closed = output<void>();
  readonly submitted = output<ClmDraftContractRequest>();

  readonly clauseTemplates = signal<ClmClauseTemplate[]>([]);
  readonly selectedTemplateIds = signal<string[]>([]);
  readonly previewEndDate = signal<string>('2027-12-31');
  readonly previewNoticeDays = signal<number>(90);
  readonly previewRenewalType = signal<ClmRenewalType>('AutoRenewEvergreen');

  readonly counterpartyTypes: readonly ClmCounterpartyType[] = ['Customer', 'Vendor', 'Landlord', 'Insurer', 'Partner'];
  readonly categories: readonly ClmContractCategory[] = [
    'SalesMsa',
    'SaaSSubscription',
    'SupplierFramework',
    'FacilityLease',
    'Insurance',
    'Maintenance',
  ];
  readonly renewalTypes: readonly ClmRenewalType[] = ['FixedTerm', 'AutoRenewEvergreen', 'Perpetual'];
  readonly indexationRules: readonly ClmIndexationRule[] = ['None', 'CH_LIK', 'IT_ISTAT_FOI'];
  readonly governingLaws: readonly ClmGoverningLaw[] = ['CH_OR', 'IT_CC', 'OTHER'];

  readonly form = this.fb.group({
    contract_number: [''],
    title: ['', [Validators.required, Validators.maxLength(255)]],
    description: [''],
    counterparty_type: ['Customer' as ClmCounterpartyType, [Validators.required]],
    counterparty_name: [''],
    category: ['SaaSSubscription' as ClmContractCategory, [Validators.required]],
    governing_law: ['CH_OR' as ClmGoverningLaw, [Validators.required]],
    effective_date: [new Date().toISOString().slice(0, 10), [Validators.required]],
    initial_end_date: ['2027-12-31'],
    renewal_type: ['AutoRenewEvergreen' as ClmRenewalType, [Validators.required]],
    renewal_term_months: [12, [Validators.min(1), Validators.max(600)]],
    termination_notice_days: [90, [Validators.required, Validators.min(0), Validators.max(3650)]],
    total_contract_value: ['12000.00', [Validators.required]],
    currency: ['CHF', [Validators.required, Validators.minLength(3), Validators.maxLength(3)]],
    indexation_rule: ['CH_LIK' as ClmIndexationRule, [Validators.required]],
    indexation_percentage: [''],
    requires_double_signature_art_1341: [false],
    clause_template_ids: [[] as string[]],
  });

  readonly computedCancellationDate = computed(() =>
    computeLastValidCancellationDate(
      this.previewEndDate() || null,
      this.previewNoticeDays(),
      this.previewRenewalType(),
    ),
  );

  readonly art1341Triggered = computed(() => {
    const selectedSet = new Set(this.selectedTemplateIds());
    const selectedClauses = this.clauseTemplates().filter((t) => selectedSet.has(t.id));
    return hasOnerousArt1341Clauses(selectedClauses);
  });

  constructor() {
    effect(() => {
      if (this.art1341Triggered()) {
        this.form.controls.requires_double_signature_art_1341.setValue(true, { emitEvent: false });
      }
    });
  }

  ngOnInit(): void {
    void this.loadTemplates();

    this.form.controls.initial_end_date.valueChanges.subscribe((v) => this.previewEndDate.set(v));
    this.form.controls.termination_notice_days.valueChanges.subscribe((v) => this.previewNoticeDays.set(Number(v ?? 0)));
    this.form.controls.renewal_type.valueChanges.subscribe((v) => this.previewRenewalType.set(v));
    this.form.controls.clause_template_ids.valueChanges.subscribe((ids) => this.selectedTemplateIds.set(ids ?? []));
  }

  private async loadTemplates(): Promise<void> {
    try {
      const res = await firstValueFrom(this.api.listClauseTemplates({ active_only: true }));
      this.clauseTemplates.set(res.data);
    } catch {
      this.clauseTemplates.set([]);
    }
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.submitted.emit({
      contract_number: raw.contract_number.trim() || null,
      title: raw.title.trim(),
      description: raw.description.trim() || null,
      counterparty_type: raw.counterparty_type,
      counterparty_name: raw.counterparty_name.trim() || null,
      category: raw.category,
      governing_law: raw.governing_law,
      effective_date: raw.effective_date,
      initial_end_date: raw.renewal_type === 'Perpetual' ? null : raw.initial_end_date || null,
      renewal_type: raw.renewal_type,
      renewal_term_months: raw.renewal_type === 'Perpetual' ? null : raw.renewal_term_months,
      termination_notice_days: Number(raw.termination_notice_days),
      total_contract_value: String(raw.total_contract_value),
      currency: raw.currency.toUpperCase(),
      indexation_rule: raw.indexation_rule,
      indexation_percentage: raw.indexation_percentage.trim() || null,
      requires_double_signature_art_1341: raw.requires_double_signature_art_1341 || this.art1341Triggered(),
      clause_template_ids: raw.clause_template_ids,
    });
  }
}
