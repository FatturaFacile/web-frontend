import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NuPractitionerCategory, NuRecord, NuRecordPayload, NuRecordStatus } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NutritionFeedbackComponent } from './nutrition-shared.components';
import { NutritionRecordFormComponent } from './nutrition-record-form.component';
import { NutritionLookupStore, NutritionRecordsStore } from './nutrition.stores';
import {
  blankToNull,
  consentGiven,
  feedbackOf,
  NuFeedback,
  recordStatusColor,
} from './nutrition.util';

/** The patients of the practice: search, filters by status and practitioner category, paging, and the drawer that opens or changes a record. */
@Component({
  selector: 'app-nutrition-patients',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NutritionFeedbackComponent,
    NutritionRecordFormComponent,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [NutritionRecordsStore],
  styleUrl: './nutrition.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.NUTRITION_PATIENTS' | translate"
      [subtitle]="'NUTRITION.PATIENTS.subtitle' | translate"
    ></app-page-header>

    <app-nutrition-feedback [feedback]="feedback()"></app-nutrition-feedback>
    @if (store.error(); as error) {
      <app-nutrition-feedback
        [feedback]="{ type: 'error', key: '', outcome: error }"
      ></app-nutrition-feedback>
    }

    <div class="toolbar">
      <label class="field" for="nu-filter-status">
        <span>{{ 'NUTRITION.FIELD.status' | translate }}</span>
        <nz-select
          nzId="nu-filter-status"
          nzAllowClear
          [nzPlaceHolder]="'NUTRITION.FILTER.all' | translate"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); search()"
        >
          @for (item of statuses(); track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'NUTRITION.V.RECORD_STATUS.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="nu-filter-category">
        <span>{{ 'NUTRITION.FIELD.practitionerCategory' | translate }}</span>
        <nz-select
          nzId="nu-filter-category"
          nzAllowClear
          [nzPlaceHolder]="'NUTRITION.FILTER.all' | translate"
          [ngModel]="category()"
          (ngModelChange)="category.set($event ?? null); search()"
        >
          @for (item of categories(); track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'NUTRITION.V.PRACTITIONER_CATEGORY.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field grow" for="nu-filter-q">
        <span>{{ 'NUTRITION.BTN.search' | translate }}</span>
        <input
          nz-input
          id="nu-filter-q"
          [placeholder]="'NUTRITION.HINT.searchPatients' | translate"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
          (keyup.enter)="search()"
        />
      </label>
      <button nz-button (click)="search()" data-test="search">
        {{ 'NUTRITION.BTN.search' | translate }}
      </button>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-patient" (click)="openNew()">
        {{ 'NUTRITION.PATIENTS.new' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        nzFrontPagination="false"
        [nzData]="store.records()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        (nzPageIndexChange)="page($event)"
        [nzNoResult]="'NUTRITION.EMPTY.patients' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'NUTRITION.COL.code' | translate }}</th>
            <th>{{ 'NUTRITION.COL.patient' | translate }}</th>
            <th>{{ 'NUTRITION.COL.age' | translate }}</th>
            <th>{{ 'NUTRITION.FIELD.practitionerCategory' | translate }}</th>
            <th>{{ 'NUTRITION.COL.consent' | translate }}</th>
            <th>{{ 'NUTRITION.COL.state' | translate }}</th>
            <th>{{ 'NUTRITION.COL.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (item of table.data; track item.id) {
            <tr data-test="patient-row">
              <td>
                <a [routerLink]="['/nutrition/patients', item.id]">{{ item.record_code }}</a>
              </td>
              <td>{{ item.patient_name }}</td>
              <td class="amount">{{ item.age }}</td>
              <td>
                {{ 'NUTRITION.V.PRACTITIONER_CATEGORY.' + item.practitioner_category | translate }}
              </td>
              <td>
                <nz-tag [nzColor]="consent(item) ? 'green' : 'gold'">{{
                  (consent(item)
                    ? 'NUTRITION.STATE.consentGiven'
                    : 'NUTRITION.STATE.consentMissing'
                  ) | translate
                }}</nz-tag>
              </td>
              <td>
                <nz-tag [nzColor]="color(item.status)">{{
                  'NUTRITION.V.RECORD_STATUS.' + item.status | translate
                }}</nz-tag>
              </td>
              <td>
                <button nz-button nzSize="small" data-test="edit" (click)="openEdit(item)">
                  {{ 'NUTRITION.BTN.edit' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzPlacement="right"
      [nzWidth]="640"
      [nzTitle]="(editing() ? 'NUTRITION.PATIENTS.edit' : 'NUTRITION.PATIENTS.new') | translate"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (drawerOpen()) {
          <app-nutrition-record-form
            [record]="editing()"
            [catalogs]="lookup.catalogs()"
            [busy]="saving()"
            [error]="drawerError()"
            (submitted)="save($event)"
            (cancelled)="close()"
          ></app-nutrition-record-form>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class NutritionPatientsComponent implements OnInit {
  protected readonly store = inject(NutritionRecordsStore);
  protected readonly lookup = inject(NutritionLookupStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly status = signal<NuRecordStatus | null>(null);
  protected readonly category = signal<NuPractitionerCategory | null>(null);
  protected readonly query = signal('');
  protected readonly feedback = signal<NuFeedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<NuRecord | null>(null);
  protected readonly drawerError = signal<NuFeedback | null>(null);
  protected readonly saving = signal(false);

  protected readonly statuses = computed(() => this.lookup.catalogs()?.record_statuses ?? []);
  protected readonly categories = computed(
    () => this.lookup.catalogs()?.practitioner_categories ?? [],
  );

  async ngOnInit(): Promise<void> {
    // `?new=1` opens the form on arrival (the quick action of the dashboard).
    if (this.route.snapshot.queryParamMap.get('new') === '1') {
      this.openNew();
    }
    await Promise.all([this.lookup.load(), this.store.load({})]);
  }

  protected search(): Promise<void> {
    return this.store.load({
      ...(this.status() ? { status: this.status() as NuRecordStatus } : {}),
      ...(this.category()
        ? { practitioner_category: this.category() as NuPractitionerCategory }
        : {}),
      ...(blankToNull(this.query()) ? { q: blankToNull(this.query()) as string } : {}),
    });
  }

  protected page(page: number): Promise<void> {
    return this.store.load({ ...this.store.filters(), page });
  }

  protected openNew(): void {
    this.editing.set(null);
    this.drawerError.set(null);
    this.drawerOpen.set(true);
  }

  protected openEdit(record: NuRecord): void {
    this.editing.set(record);
    this.drawerError.set(null);
    this.drawerOpen.set(true);
  }

  protected close(): void {
    this.drawerOpen.set(false);
  }

  protected async save(payload: NuRecordPayload): Promise<void> {
    const current = this.editing();
    this.saving.set(true);
    const outcome = await this.store.save(payload, current?.id ?? null);
    this.saving.set(false);

    if (!outcome.ok) {
      this.drawerError.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.recordSaved'));
      return;
    }

    this.drawerOpen.set(false);
    if (current === null && outcome.id) {
      await this.router.navigate(['/nutrition/patients', outcome.id]);
      return;
    }
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.recordSaved'));
  }

  protected consent(record: NuRecord): boolean {
    return consentGiven(record);
  }

  protected color(status: NuRecordStatus): string {
    return recordStatusColor(status);
  }
}
