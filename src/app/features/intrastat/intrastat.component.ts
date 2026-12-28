import { UpperCasePipe } from '@angular/common';
import { Component, computed, inject, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { tap } from 'rxjs';
import { AbstractControl, FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpaceModule } from 'ng-zorro-antd/space';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FetchGridModel,
  IntrastatApiService,
  IntrastatCodeList,
  IntrastatDeclaration,
  IntrastatDeclarationLine,
  IntrastatDeclarationRequest,
  IntrastatDeclarationSummary,
  IntrastatExportChannel,
  IntrastatFlow,
  IntrastatGenerateRequest,
  IntrastatLineRequest,
  IntrastatPeriodicity,
  IntrastatPeriodicityThresholds,
  IntrastatProductProfile,
  IntrastatProductProfileRequest,
  IntrastatSubmitRequest,
  IntrastatSupplyKind,
  TranslateService,
} from '@core';
import { BaseTableComponent, MoneyPipe, PageHeaderComponent, ResourcePanelComponent, TableColumnDef, TranslatePipe, IconActionDirective, ModalActionsDirective, GridExportDirective, GridSortPipe, GridFilterListPipe, GridFilterFnPipe } from '@shared';
import { TRANSMISSIONS_PANEL, TRANSMIT_PANEL } from './intrastat-transmissions.panel';

/** Mirrors `required_if:channel,customs`. */
function requiredForCustoms(control: AbstractControl) {
  return control.parent?.get('channel')?.value === 'customs' && (control.value === null || control.value === '') ? { required: true } : null;
}

/** Used until the code lists of the server arrive (or when they cannot be loaded). */
const FALLBACK_DELIVERY_TERM_GROUPS: Record<string, string[]> = {
  C: ['CFR', 'CIF', 'CPT', 'CIP'],
  D: ['DAP', 'DPU'],
  F: ['FCA', 'FAS', 'FOB'],
  E: ['EXW'],
};
const FALLBACK_TRANSPORT_MODES: Record<string, string> = {
  '3': 'Trasporto stradale',
  '1': 'Trasporto marittimo',
  '4': 'Trasporto aereo',
  '2': 'Trasporto ferroviario',
};

@Component({
  selector: 'app-intrastat',
  styleUrl: './intrastat.component.scss',
  imports: [
    BaseTableComponent,
    GridExportDirective,
    GridSortPipe, GridFilterListPipe, GridFilterFnPipe,
    ResourcePanelComponent,
    IconActionDirective,
    ModalActionsDirective,
    UpperCasePipe,
    FormsModule,
    ReactiveFormsModule,
    NzCardModule,
    NzTabsModule,
    NzTableModule,
    NzTagModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzFormModule,
    NzModalModule,
    NzDescriptionsModule,
    NzSpaceModule,
    NzStatisticModule,
    NzPopconfirmModule,
    NzRadioModule,
    NzSwitchModule,
    NzAlertModule,
    NzIconModule,
    NzEmptyModule,
    PageHeaderComponent,
    MoneyPipe,
    TranslatePipe,
  ],
  templateUrl: './intrastat.component.html',
})
export class IntrastatComponent {
  private readonly api = inject(IntrastatApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly selectedTabIndex = signal<number>(0);
  readonly selectedYear = signal<number>(2026);
  readonly filterFlow = signal<string>('');

  // --- TAB 0: DECLARATIONS ---
  /** Totals over the whole filtered list, sent by the API next to each page of declarations. */
  readonly summary = signal<IntrastatDeclarationSummary>({ sales_total_eur: 0, purchases_total_eur: 0, draft_count: 0, submitted_count: 0 });
  readonly declarationsGrid = new FetchGridModel<IntrastatDeclaration, { flow?: string; year?: number; page?: number; per_page?: number; search?: string }>(
    (query) =>
      this.api.getDeclarations(query).pipe(
        tap((res) => {
          const summary = (res as { summary?: IntrastatDeclarationSummary }).summary;
          if (summary) {
            this.summary.set(summary);
          }
        }),
      ),
  );
  readonly declarations = this.declarationsGrid.items;
  readonly selectedDeclaration = signal<IntrastatDeclaration | null>(null);
  readonly drawerVisible = signal<boolean>(false);
  readonly transmissionsVisible = signal<boolean>(false);
  readonly transmissionsPanel = computed(() =>
    this.selectedDeclaration()?.status === 'validated' ? TRANSMIT_PANEL : TRANSMISSIONS_PANEL,
  );
  readonly transmissionsContext = computed(() => ({ id: this.selectedDeclaration()?.id }));
  readonly createModalVisible = signal<boolean>(false);
  readonly submitModalVisible = signal<boolean>(false);
  readonly lineModalVisible = signal<boolean>(false);
  readonly selectedLine = signal<IntrastatDeclarationLine | null>(null);

  // --- TAB 1: GENERATION ---
  readonly generateLoading = signal<boolean>(false);

  // --- TAB 2: PERIODICITY & THRESHOLDS ---
  readonly periodicity = signal<IntrastatPeriodicityThresholds | null>(null);
  readonly periodicityLoading = signal<boolean>(false);

  // --- TAB 3: PRODUCT PROFILES ---
  readonly productProfilesGrid = new FetchGridModel<IntrastatProductProfile>((query) => this.api.getProductProfiles(query));
  readonly productProfiles = this.productProfilesGrid.items;
  readonly profileModalVisible = signal<boolean>(false);
  readonly selectedProductProfile = signal<IntrastatProductProfile | null>(null);

  // Code lists of the forms (Table C transport modes, Table D delivery term groups): the server owns them
  readonly codes = signal<IntrastatCodeList | null>(null);
  readonly deliveryTermOptions = computed(() =>
    Object.entries(this.codes()?.delivery_term_groups ?? FALLBACK_DELIVERY_TERM_GROUPS).map(([group, terms]) => ({
      value: group,
      label: `${group} - ${terms.join(' / ')}`,
    })),
  );
  readonly transportModeOptions = computed(() =>
    Object.entries(this.codes()?.transport_modes ?? FALLBACK_TRANSPORT_MODES).map(([code, label]) => ({
      value: code,
      label: `${code} - ${label}`,
    })),
  );

  // Export Dialog
  readonly exportModalVisible = signal<boolean>(false);
  readonly exportResult = signal<{ file_name: string; content?: string } | null>(null);

  // Derived metrics
  readonly totalSalesEur = computed(() => this.summary().sales_total_eur);
  readonly totalPurchasesEur = computed(() => this.summary().purchases_total_eur);
  readonly totalDraftCount = computed(() => this.summary().draft_count);
  readonly totalSubmittedCount = computed(() => this.summary().submitted_count);

  // Forms
  readonly createForm = this.fb.group({
    flow: ['sales' as IntrastatFlow, [Validators.required]],
    year: [2026, [Validators.required, Validators.min(2022), Validators.max(2099)]],
    periodicity: ['M' as IntrastatPeriodicity, [Validators.required]],
    period: [3, [Validators.required, Validators.min(1), Validators.max(12)]],
    reference_number: [1, [Validators.min(1), Validators.max(999999)]],
    content_code: [0],
    special_case_code: [0],
    includes_statistical_data: [false],
    has_annual_flows_above_20_million: [false],
    notes: ['', [Validators.maxLength(2000)]],
  });

  readonly generateForm = this.fb.group({
    flow: ['sales' as IntrastatFlow, [Validators.required]],
    year: [2026, [Validators.required, Validators.min(2022), Validators.max(2099)]],
    periodicity: ['M' as IntrastatPeriodicity, [Validators.required]],
    period: [3, [Validators.required, Validators.min(1), Validators.max(12)]],
    unclassified_as: ['goods' as 'goods' | 'services'],
    transaction_nature_a: ['1'],
    delivery_terms: ['C'],
    transport_mode: ['3'],
    province_code: ['MI', [Validators.pattern(/^[A-Z]{2}$/)]],
  });

  readonly submitForm = this.fb.group({
    protocol_number: ['', [Validators.required, Validators.maxLength(30)]],
  });

  readonly lineForm = this.fb.group({
    section: [1, [Validators.required, Validators.min(1), Validators.max(4)]],
    partner_country_code: ['DE', [Validators.pattern(/^[A-Z]{2}$/)]],
    partner_vat_number: ['123456789', [Validators.pattern(/^[A-Z0-9]{1,12}$/)]],
    amount_eur: [1000, [Validators.min(0), Validators.max(9999999999999), Validators.pattern(/^\d+$/)]],
    cn8_code: ['84212100', [Validators.pattern(/^\d{8}$/)]],
    net_mass_kg: [50, [Validators.min(0), Validators.max(9999999999), Validators.pattern(/^\d+$/)]],
    delivery_terms: ['C'],
    transport_mode: ['3'],
  });

  readonly profileForm = this.fb.group({
    product_id: ['', [Validators.required]],
    cn8_code: ['', [Validators.pattern(/^\d{8}$/)]],
    supply_kind: ['goods' as IntrastatSupplyKind, [Validators.required]],
    service_code: ['', [Validators.pattern(/^\d{6}$/)]],
    origin_country_code: ['IT', [Validators.pattern(/^[A-Z]{2}$/)]],
  });

  readonly exportForm = this.fb.group({
    channel: ['entratel' as IntrastatExportChannel, [Validators.required]],
    customs_section_code: ['', [Validators.required, Validators.pattern(/^\d{1,6}$/)]],
    user_code: ['', [requiredForCustoms, Validators.pattern(/^[A-Za-z0-9]{4}$/)]],
    site_progressive: [null as number | null, [requiredForCustoms, Validators.min(1), Validators.max(999)]],
    sender_code: ['', [Validators.maxLength(16), Validators.pattern(/^[A-Za-z0-9]*$/)]],
    transmission_date: [''],
    sequence: ['', [Validators.pattern(/^([A-Za-z0-9]{2})?$/)]],
  });

  private readonly channelSync = this.exportForm.controls.channel.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
    this.exportForm.controls.user_code.updateValueAndValidity();
    this.exportForm.controls.site_progressive.updateValueAndValidity();
  });

  readonly exportFormVisible = signal<boolean>(false);
  private readonly exportTarget = signal<IntrastatDeclaration | null>(null);

  private readonly modelTpl = viewChild<TemplateRef<unknown>>('modelTpl');
  private readonly flowTpl = viewChild<TemplateRef<unknown>>('flowTpl');
  private readonly periodTpl = viewChild<TemplateRef<unknown>>('periodTpl');
  private readonly referenceTpl = viewChild<TemplateRef<unknown>>('referenceTpl');
  private readonly statusTpl = viewChild<TemplateRef<unknown>>('statusTpl');
  private readonly protocolTpl = viewChild<TemplateRef<unknown>>('protocolTpl');
  private readonly profileIdTpl = viewChild<TemplateRef<unknown>>('profileIdTpl');
  private readonly profileNameTpl = viewChild<TemplateRef<unknown>>('profileNameTpl');
  private readonly profileCnTpl = viewChild<TemplateRef<unknown>>('profileCnTpl');

  protected readonly declarationColumns = computed<TableColumnDef<IntrastatDeclaration>[]>(() => [
    { key: 'model', header: 'INTRASTAT.MODEL', customCellTemplate: this.modelTpl() },
    { key: 'flow', header: 'INTRASTAT.FLOW', valueGetter: (d) => this.flowLabel(d.flow), valueLabel: (value) => this.flowLabel(value), customCellTemplate: this.flowTpl() },
    { key: 'period', serverKey: 'period_label', header: 'INTRASTAT.PERIOD', valueGetter: (d) => `${d.year} / ${d.periodicity}${d.period}`, customCellTemplate: this.periodTpl() },
    { key: 'reference_number', header: 'INTRASTAT.REF_NUMBER', valueGetter: (d) => `#${d.reference_number}`, customCellTemplate: this.referenceTpl() },
    { key: 'status', header: 'INTRASTAT.STATUS', valueGetter: (d) => d.status.toUpperCase(), valueLabel: (value) => value.toUpperCase(), customCellTemplate: this.statusTpl() },
    { key: 'protocol_number', header: 'INTRASTAT.PROTOCOL', valueGetter: (d) => d.protocol_number || '-', customCellTemplate: this.protocolTpl() },
  ]);

  protected readonly profileColumns = computed<TableColumnDef<IntrastatProductProfile>[]>(() => [
    { key: 'product_id', header: 'INTRASTAT.PRODUCT_ID', customCellTemplate: this.profileIdTpl() },
    { key: 'product_name', serverKey: 'product.name', header: 'INTRASTAT.PRODUCT_NAME', valueGetter: (p) => p.product_name || '-', customCellTemplate: this.profileNameTpl() },
    { key: 'cn8_code', header: 'INTRASTAT.CN8_CODE', customCellTemplate: this.profileCnTpl() },
    { key: 'supply_kind', header: 'INTRASTAT.SUPPLY_KIND', valueGetter: (p) => (p.supply_kind ? this.supplyKindLabel(p.supply_kind) : '-'), valueLabel: (value) => this.supplyKindLabel(value) },
    { key: 'origin_country_code', header: 'INTRASTAT.ORIGIN_COUNTRY', valueGetter: (p) => p.origin_country_code || '-' },
  ]);

  constructor() {
    this.declarationsGrid.setFilter({ year: this.selectedYear() });
    this.loadPeriodicity();
    this.api.getCodes().subscribe({ next: (res) => this.codes.set(res.data), error: () => this.codes.set(null) });
  }

  // --- TAB 0: DECLARATIONS ---
  loadDeclarations(): void {
    this.declarationsGrid.setFilter({ flow: this.filterFlow() || undefined, year: this.selectedYear() });
    this.declarationsGrid.reload();
  }

  protected flowLabel(flow: string): string {
    return this.translate.instant(flow === 'sales' ? 'INTRASTAT.SALES' : 'INTRASTAT.PURCHASES');
  }

  protected supplyKindLabel(kind: string): string {
    return this.translate.instant('INTRASTAT.SUPPLY_' + kind.toUpperCase());
  }

  openCreateModal(): void {
    this.createForm.reset({
      flow: 'sales',
      year: this.selectedYear(),
      periodicity: 'M',
      period: 1,
      reference_number: 1,
      content_code: 0,
      special_case_code: 0,
      includes_statistical_data: false,
      has_annual_flows_above_20_million: false,
      notes: '',
    });
    this.createModalVisible.set(true);
  }

  submitCreateDeclaration(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }
    const val = this.createForm.getRawValue();
    const payload: IntrastatDeclarationRequest = {
      flow: val.flow,
      year: val.year,
      periodicity: val.periodicity,
      period: val.period,
      reference_number: val.reference_number || undefined,
      content_code: val.content_code,
      special_case_code: val.special_case_code,
      includes_statistical_data: val.includes_statistical_data,
      has_annual_flows_above_20_million: val.has_annual_flows_above_20_million,
      notes: val.notes || undefined,
    };

    this.api.createDeclaration(payload).subscribe({
      next: () => {
        this.message.success(this.translate.instant('INTRASTAT.DECLARATION_CREATED'));
        this.createModalVisible.set(false);
        this.loadDeclarations();
      },
      error: () => {
        this.message.error(this.translate.instant('INTRASTAT.ACTION_ERROR'));
      },
    });
  }

  validateDeclaration(d: IntrastatDeclaration): void {
    this.api.validateDeclaration(d.id).subscribe({
      next: (res) => {
        if (res.data?.is_valid || res.data?.status === 'validated') {
          this.message.success(this.translate.instant('INTRASTAT.VALIDATION_SUCCESS'));
        } else {
          this.message.warning(this.translate.instant('INTRASTAT.VALIDATION_WARNINGS'));
        }
        this.loadDeclarations();
      },
      error: () => {
        this.message.error(this.translate.instant('INTRASTAT.ACTION_ERROR'));
      },
    });
  }

  openSubmitModal(d: IntrastatDeclaration): void {
    this.selectedDeclaration.set(d);
    this.submitForm.reset({ protocol_number: 'PROT-DOGANE-' + Date.now().toString().slice(-6) });
    this.submitModalVisible.set(true);
  }

  confirmSubmit(): void {
    const d = this.selectedDeclaration();
    if (!d || this.submitForm.invalid) {
      this.submitForm.markAllAsTouched();
      return;
    }
    const val = this.submitForm.getRawValue();
    const payload: IntrastatSubmitRequest = { protocol_number: val.protocol_number };

    this.api.submitDeclaration(d.id, payload).subscribe({
      next: () => {
        this.message.success(this.translate.instant('INTRASTAT.SUBMITTED_SUCCESS'));
        this.submitModalVisible.set(false);
        this.loadDeclarations();
      },
      error: () => {
        this.message.error(this.translate.instant('INTRASTAT.ACTION_ERROR'));
      },
    });
  }

  exportScdata(d: IntrastatDeclaration): void {
    this.exportTarget.set(d);
    this.exportFormVisible.set(true);
  }

  confirmExport(): void {
    const d = this.exportTarget();
    if (!d || this.exportForm.invalid) {
      this.exportForm.markAllAsTouched();
      return;
    }
    const val = this.exportForm.getRawValue();
    const isCustoms = val.channel === 'customs';
    this.api
      .exportDeclaration({
        declaration_ids: [d.id],
        channel: val.channel,
        customs_section_code: val.customs_section_code,
        user_code: isCustoms ? val.user_code : undefined,
        site_progressive: isCustoms ? val.site_progressive : undefined,
        sender_code: val.sender_code || undefined,
        transmission_date: val.transmission_date || undefined,
        sequence: val.sequence || undefined,
      })
      .subscribe({
      next: (res) => {
        this.exportFormVisible.set(false);
        this.exportResult.set(res);
        this.exportModalVisible.set(true);
      },
      error: () => {
        this.message.error(this.translate.instant('INTRASTAT.ACTION_ERROR'));
      },
    });
  }

  deleteDeclaration(id: string): void {
    this.api.deleteDeclaration(id).subscribe({
      next: () => {
        this.message.success(this.translate.instant('INTRASTAT.DECLARATION_DELETED'));
        this.loadDeclarations();
      },
      error: () => {
        this.message.error(this.translate.instant('INTRASTAT.ACTION_ERROR'));
      },
    });
  }

  openDeclarationDrawer(d: IntrastatDeclaration): void {
    this.api.getDeclaration(d.id).subscribe({
      next: (res) => {
        this.selectedDeclaration.set(res?.data || d);
        this.drawerVisible.set(true);
      },
      error: () => {
        this.selectedDeclaration.set(d);
        this.drawerVisible.set(true);
      },
    });
  }

  closeDeclarationDrawer(): void {
    this.drawerVisible.set(false);
    this.selectedDeclaration.set(null);
    if (this.transmissionsVisible()) {
      this.transmissionsVisible.set(false);
      this.loadDeclarations(); // a transmission changes the status of the declaration
    }
  }

  // Lines
  openAddLineModal(): void {
    this.selectedLine.set(null);
    this.lineForm.reset({
      section: 1,
      partner_country_code: 'DE',
      partner_vat_number: '',
      amount_eur: 1000,
      cn8_code: '84212100',
      net_mass_kg: 50,
      delivery_terms: 'C',
      transport_mode: '3',
    });
    this.lineModalVisible.set(true);
  }

  saveLine(): void {
    const d = this.selectedDeclaration();
    if (!d || this.lineForm.invalid) {
      this.lineForm.markAllAsTouched();
      return;
    }
    const val = this.lineForm.getRawValue();
    const payload: IntrastatLineRequest = {
      section: val.section,
      partner_country_code: val.partner_country_code,
      partner_vat_number: val.partner_vat_number || undefined,
      amount_eur: val.amount_eur,
      cn8_code: val.cn8_code || undefined,
      net_mass_kg: val.net_mass_kg || undefined,
      delivery_terms: val.delivery_terms || undefined,
      transport_mode: val.transport_mode || undefined,
    };

    this.api.addLine(d.id, payload).subscribe({
      next: () => {
        this.message.success(this.translate.instant('INTRASTAT.LINE_SAVED'));
        this.lineModalVisible.set(false);
        this.openDeclarationDrawer(d);
        this.loadDeclarations();
      },
      error: () => {
        this.message.error(this.translate.instant('INTRASTAT.ACTION_ERROR'));
      },
    });
  }

  deleteLine(lineId: string): void {
    const d = this.selectedDeclaration();
    if (!d) return;

    this.api.deleteLine(d.id, lineId).subscribe({
      next: () => {
        this.message.success(this.translate.instant('INTRASTAT.LINE_DELETED'));
        this.openDeclarationDrawer(d);
        this.loadDeclarations();
      },
      error: () => {
        this.message.error(this.translate.instant('INTRASTAT.ACTION_ERROR'));
      },
    });
  }

  // --- TAB 1: AUTO GENERATE ---
  executeAutoGenerate(): void {
    if (this.generateForm.invalid) {
      this.generateForm.markAllAsTouched();
      return;
    }
    this.generateLoading.set(true);
    const val = this.generateForm.getRawValue();

    const payload: IntrastatGenerateRequest = {
      flow: val.flow,
      year: val.year,
      periodicity: val.periodicity,
      period: val.period,
      unclassified_as: val.unclassified_as,
      defaults: {
        transaction_nature_a: val.transaction_nature_a,
        delivery_terms: val.delivery_terms,
        transport_mode: val.transport_mode,
        province_code: val.province_code,
      },
    };

    this.api.generateDeclaration(payload).subscribe({
      next: () => {
        this.generateLoading.set(false);
        this.message.success(this.translate.instant('INTRASTAT.GENERATE_SUCCESS'));
        this.selectedTabIndex.set(0);
        this.loadDeclarations();
      },
      error: () => {
        this.generateLoading.set(false);
        this.message.error(this.translate.instant('INTRASTAT.ACTION_ERROR'));
      },
    });
  }

  // --- TAB 2: PERIODICITY ---
  loadPeriodicity(): void {
    this.periodicityLoading.set(true);
    this.api.getPeriodicity(this.selectedYear()).subscribe({
      next: (res) => {
        this.periodicity.set(res?.data || null);
        this.periodicityLoading.set(false);
      },
      error: () => {
        this.periodicityLoading.set(false);
      },
    });
  }

  advisedPeriodicity(p: IntrastatPeriodicityThresholds): IntrastatPeriodicity {
    if (p.advised_periodicity) {
      return p.advised_periodicity;
    }
    if (
      p.sales_goods?.periodicity === 'M' ||
      p.sales_services?.periodicity === 'M' ||
      p.purchases_goods?.monthly_list_required ||
      p.purchases_services?.monthly_list_required
    ) {
      return 'M';
    }
    return 'T';
  }

  categoryAmount(
    p: IntrastatPeriodicityThresholds,
    key: 'sales_goods' | 'sales_services' | 'purchases_goods' | 'purchases_services',
  ): number {
    const flatKey = `${key}_amount` as const;
    const flatVal = p[flatKey];
    if (typeof flatVal === 'number') {
      return flatVal;
    }
    const totals = p[key]?.quarterly_totals;
    if (!totals) {
      return 0;
    }
    const nums = Object.values(totals).map((v) => Number(v) || 0);
    return nums.length > 0 ? Math.max(...nums) : 0;
  }

  categoryThreshold(
    p: IntrastatPeriodicityThresholds,
    key: 'sales_goods' | 'sales_services' | 'purchases_goods' | 'purchases_services',
    fallback: number,
  ): number {
    const cat = p[key];
    return cat?.quarterly_ceiling ?? cat?.monthly_threshold ?? fallback;
  }

  // --- TAB 3: PRODUCT PROFILES ---
  loadProductProfiles(): void {
    this.productProfilesGrid.reload();
  }

  openCreateProfileModal(): void {
    this.selectedProductProfile.set(null);
    this.profileForm.reset({
      product_id: '',
      supply_kind: 'goods',
      cn8_code: '',
      service_code: '',
      origin_country_code: 'IT',
    });
    this.profileModalVisible.set(true);
  }

  saveProductProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    const val = this.profileForm.getRawValue();
    const payload: IntrastatProductProfileRequest = {
      supply_kind: val.supply_kind,
      cn8_code: val.cn8_code || undefined,
      service_code: val.service_code || undefined,
      origin_country_code: val.origin_country_code || undefined,
    };

    this.api.setProductProfile(val.product_id, payload).subscribe({
      next: () => {
        this.message.success(this.translate.instant('INTRASTAT.PROFILE_SAVED'));
        this.profileModalVisible.set(false);
        this.loadProductProfiles();
      },
      error: () => {
        this.message.error(this.translate.instant('INTRASTAT.ACTION_ERROR'));
      },
    });
  }

  deleteProductProfile(productId: string): void {
    this.api.deleteProductProfile(productId).subscribe({
      next: () => {
        this.message.success(this.translate.instant('INTRASTAT.PROFILE_DELETED'));
        this.loadProductProfiles();
      },
      error: () => {
        this.message.error(this.translate.instant('INTRASTAT.ACTION_ERROR'));
      },
    });
  }

  getStatusBadgeColor(status: string): string {
    switch (status) {
      case 'submitted':
        return 'success';
      case 'validated':
        return 'blue';
      case 'draft':
        return 'warning';
      default:
        return 'default';
    }
  }

  getFlowColor(flow: string): string {
    return flow === 'sales' ? 'blue' : 'orange';
  }
}
