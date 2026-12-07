import { CurrencyPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { GR_PROJECT_TYPES, GrProject, GrProjectPayload, GrProjectType, I18nService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { GrantsFeedbackComponent } from './grants-shared.components';
import { GrantsLookupStore, GrantsProjectsStore } from './grants.stores';
import {
  blankToNull,
  cupRequired,
  enumKey,
  errorText,
  feedbackOf,
  GrFeedback,
  numberOrNull,
} from './grants.util';

/** Subsidised projects (Transizione 5.0, Industria 4.0, R&D credit, Innosuisse, SEFRI / Horizon, regional grants with CUP): list, filters, create and edit. */
@Component({
  selector: 'app-grants-projects',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FormsModule,
    GrantsFeedbackComponent,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [GrantsProjectsStore],
  styleUrl: './grants.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.GRANTS_PROJECTS' | translate"
      [subtitle]="'GRANTS.PROJECTS.subtitle' | translate"
    ></app-page-header>

    <app-grants-feedback [feedback]="feedback()"></app-grants-feedback>

    <div class="toolbar">
      <div class="field">
        <label for="grants-type-filter">{{ 'GRANTS.FIELD.project_type' | translate }}</label>
        <nz-select
          nzAllowClear
          id="grants-type-filter"
          data-test="type-filter"
          [ngModel]="type()"
          (ngModelChange)="filterType($event)"
        >
          @for (option of types; track option) {
            <nz-option [nzValue]="option" [nzLabel]="typeLabel(option) | translate"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field grow">
        <label for="grants-search">{{ 'GRANTS.ACTION.search' | translate }}</label>
        <input
          nz-input
          id="grants-search"
          data-test="search"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keyup.enter)="reload()"
        />
      </div>
      <button nz-button data-test="reload" (click)="reload()">
        {{ 'GRANTS.ACTION.apply' | translate }}
      </button>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-project" (click)="openCreate()">
        {{ 'GRANTS.PROJECTS.new' | translate }}
      </button>
    </div>

    <nz-table
      #table
      nzSize="small"
      [nzData]="store.items()"
      [nzLoading]="store.loading()"
      [nzShowPagination]="false"
      [nzNoResult]="'GRANTS.PROJECTS.empty' | translate"
    >
      <thead>
        <tr>
          <th>{{ 'GRANTS.FIELD.code' | translate }}</th>
          <th>{{ 'GRANTS.FIELD.title' | translate }}</th>
          <th>{{ 'GRANTS.FIELD.project_type' | translate }}</th>
          <th>{{ 'GRANTS.FIELD.cup_code' | translate }}</th>
          <th class="numeric">{{ 'GRANTS.FIELD.approved_grant_amount' | translate }}</th>
          <th>{{ 'GRANTS.COL.status' | translate }}</th>
          <th>{{ 'GRANTS.COL.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (project of table.data; track project.id) {
          <tr [attr.data-test]="'project-' + project.id">
            <td>{{ project.code }}</td>
            <td>{{ project.title }}</td>
            <td>{{ typeLabel(project.project_type) | translate }}</td>
            <td>{{ project.cup_code ?? '—' }}</td>
            <td class="numeric">
              {{ project.approved_grant_amount | currency: project.currency : 'symbol' : '1.0-0' }}
            </td>
            <td>
              <nz-tag>{{ statusLabel(project.status) | translate }}</nz-tag>
            </td>
            <td>
              @if (project.project_type === 'Transition50_IT') {
                <a [routerLink]="['/grants/projects', project.id, 'dossier']">{{
                  'GRANTS.ACTION.openDossier' | translate
                }}</a>
                ·
              }
              <button type="button" nz-button nzType="link" nzSize="small" (click)="openEdit(project)" data-test="edit">{{
                'GRANTS.ACTION.edit' | translate
              }}</button>
              ·
              <a
                nz-popconfirm
                [nzPopconfirmTitle]="'GRANTS.PROJECTS.confirmDelete' | translate"
                (nzOnConfirm)="remove(project)"
                data-test="delete"
                >{{ 'GRANTS.ACTION.delete' | translate }}</a
              >
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="dialogOpen()"
      [nzTitle]="(editing() ? 'GRANTS.PROJECTS.edit' : 'GRANTS.PROJECTS.new') | translate"
      [nzOkText]="'GRANTS.ACTION.save' | translate"
      [nzCancelText]="'GRANTS.ACTION.cancel' | translate"
      [nzOkDisabled]="form.invalid || (needsCup() && !form.controls.cup_code.value.trim())"
      (nzOnOk)="save()"
      (nzOnCancel)="dialogOpen.set(false)"
      nzWidth="720"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as message) {
          <p class="hint" data-test="dialog-error">{{ message }}</p>
        }
        <form [formGroup]="form" class="form-grid">
          <div class="field">
            <label for="gp-code">{{ 'GRANTS.FIELD.code' | translate }}</label>
            <input nz-input id="gp-code" formControlName="code" />
          </div>
          <div class="field">
            <label for="gp-title">{{ 'GRANTS.FIELD.title' | translate }}</label>
            <input nz-input id="gp-title" formControlName="title" />
          </div>
          <div class="field">
            <label for="gp-type">{{ 'GRANTS.FIELD.project_type' | translate }}</label>
            <nz-select id="gp-type" formControlName="project_type">
              @for (option of types; track option) {
                <nz-option [nzValue]="option" [nzLabel]="typeLabel(option) | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="gp-cup">{{ 'GRANTS.FIELD.cup_code' | translate }}</label>
            <input nz-input id="gp-cup" formControlName="cup_code" />
            @if (needsCup()) {
              <span class="hint">{{ 'GRANTS.PROJECTS.cupRequired' | translate }}</span>
            }
          </div>
          <div class="field">
            <label for="gp-authority">{{ 'GRANTS.FIELD.granting_authority' | translate }}</label>
            <nz-select id="gp-authority" formControlName="granting_authority">
              @for (authority of authorities; track authority) {
                <nz-option
                  [nzValue]="authority"
                  [nzLabel]="'GRANTS.AUTH.' + authority | translate"
                ></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="gp-portal">{{ 'GRANTS.FIELD.external_portal_ref' | translate }}</label>
            <input nz-input id="gp-portal" formControlName="external_portal_ref" />
          </div>
          <div class="field">
            <label for="gp-start">{{ 'GRANTS.FIELD.start_date' | translate }}</label>
            <input nz-input id="gp-start" type="date" formControlName="start_date" />
          </div>
          <div class="field">
            <label for="gp-end">{{ 'GRANTS.FIELD.end_date' | translate }}</label>
            <input nz-input id="gp-end" type="date" formControlName="end_date" />
          </div>
          <div class="field">
            <label for="gp-budget">{{ 'GRANTS.FIELD.total_approved_budget' | translate }}</label>
            <nz-input-number
              id="gp-budget"
              formControlName="total_approved_budget"
              [nzMin]="0"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="gp-grant">{{ 'GRANTS.FIELD.approved_grant_amount' | translate }}</label>
            <nz-input-number
              id="gp-grant"
              formControlName="approved_grant_amount"
              [nzMin]="0"
            ></nz-input-number>
          </div>
          @if (isSwiss()) {
            <div class="field">
              <label for="gp-cash">{{ 'GRANTS.FIELD.cash_contribution_budget' | translate }}</label>
              <nz-input-number
                id="gp-cash"
                formControlName="cash_contribution_budget"
                [nzMin]="0"
              ></nz-input-number>
            </div>
            <div class="field">
              <label for="gp-kind">{{
                'GRANTS.FIELD.in_kind_contribution_budget' | translate
              }}</label>
              <nz-input-number
                id="gp-kind"
                formControlName="in_kind_contribution_budget"
                [nzMin]="0"
              ></nz-input-number>
            </div>
          }
          <div class="field">
            <label for="gp-lock">{{ 'GRANTS.FIELD.double_dipping_strict_lock' | translate }}</label>
            <nz-switch id="gp-lock" formControlName="double_dipping_strict_lock"></nz-switch>
          </div>
          <div class="field" style="grid-column: 1 / -1">
            <label for="gp-clause">{{
              'GRANTS.FIELD.statutory_clause_template' | translate
            }}</label>
            <textarea
              nz-input
              id="gp-clause"
              rows="2"
              formControlName="statutory_clause_template"
            ></textarea>
            <span class="hint">{{ 'GRANTS.PROJECTS.clauseHint' | translate }}</span>
          </div>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class GrantsProjectsComponent implements OnInit {
  protected readonly store = inject(GrantsProjectsStore);
  private readonly lookup = inject(GrantsLookupStore);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly types = GR_PROJECT_TYPES;
  protected readonly authorities = ['GSE', 'MIMIT', 'Innosuisse', 'SEFRI', 'Cantonal', 'Regional'];
  protected readonly type = signal<GrProjectType | ''>('');
  protected readonly search = signal('');
  protected readonly feedback = signal<GrFeedback | null>(null);
  protected readonly dialogOpen = signal(false);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly editing = signal<GrProject | null>(null);

  protected readonly form = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(40)]],
    title: ['', [Validators.required, Validators.maxLength(255)]],
    project_type: this.fb.control<GrProjectType>('Transition50_IT'),
    cup_code: [''],
    granting_authority: ['GSE', Validators.required],
    external_portal_ref: [''],
    statutory_clause_template: [''],
    start_date: [''],
    end_date: [''],
    total_approved_budget: this.fb.control<number | null>(null),
    approved_grant_amount: this.fb.control<number | null>(null),
    cash_contribution_budget: this.fb.control<number | null>(null),
    in_kind_contribution_budget: this.fb.control<number | null>(null),
    double_dipping_strict_lock: [true],
  });

  private readonly selectedType = signal<GrProjectType>('Transition50_IT');
  protected readonly needsCup = computed(() =>
    cupRequired(this.lookup.catalogs()?.project_types ?? [], this.selectedType()),
  );
  protected readonly isSwiss = computed(
    () =>
      this.lookup.catalogs()?.project_types.find((info) => info.code === this.selectedType())
        ?.swiss ?? false,
  );

  ngOnInit(): void {
    void this.lookup.load();
    void this.store.load({});
    this.form.controls.project_type.valueChanges.subscribe((value) => this.selectedType.set(value));
  }

  protected typeLabel(type: GrProjectType): string {
    return enumKey('PROJECT_TYPE', type);
  }

  protected statusLabel(status: string): string {
    return enumKey('PROJECT_STATUS', status);
  }

  protected filterType(value: GrProjectType | null): void {
    this.type.set(value ?? '');
    void this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.load({ project_type: this.type(), search: this.search() });
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.dialogError.set(null);
    this.form.reset({
      project_type: 'Transition50_IT',
      granting_authority: 'GSE',
      double_dipping_strict_lock: true,
    });
    this.selectedType.set('Transition50_IT');
    this.dialogOpen.set(true);
  }

  protected openEdit(project: GrProject): void {
    this.editing.set(project);
    this.dialogError.set(null);
    this.form.reset({
      code: project.code,
      title: project.title,
      project_type: project.project_type,
      cup_code: project.cup_code ?? '',
      granting_authority: project.granting_authority,
      external_portal_ref: project.external_portal_ref ?? '',
      statutory_clause_template: project.statutory_clause_template ?? '',
      start_date: project.start_date ?? '',
      end_date: project.end_date ?? '',
      total_approved_budget: project.total_approved_budget,
      approved_grant_amount: project.approved_grant_amount,
      cash_contribution_budget: project.cash_contribution_budget,
      in_kind_contribution_budget: project.in_kind_contribution_budget,
      double_dipping_strict_lock: project.double_dipping_strict_lock,
    });
    this.selectedType.set(project.project_type);
    this.dialogOpen.set(true);
  }

  protected async save(): Promise<void> {
    const value = this.form.getRawValue();
    const payload: GrProjectPayload = {
      code: value.code.trim(),
      title: value.title.trim(),
      project_type: value.project_type,
      cup_code: blankToNull(value.cup_code),
      granting_authority: value.granting_authority,
      external_portal_ref: blankToNull(value.external_portal_ref),
      statutory_clause_template: blankToNull(value.statutory_clause_template),
      start_date: blankToNull(value.start_date),
      end_date: blankToNull(value.end_date),
      total_approved_budget: numberOrNull(value.total_approved_budget),
      approved_grant_amount: numberOrNull(value.approved_grant_amount),
      cash_contribution_budget: numberOrNull(value.cash_contribution_budget),
      in_kind_contribution_budget: numberOrNull(value.in_kind_contribution_budget),
      double_dipping_strict_lock: value.double_dipping_strict_lock,
    };
    const outcome = await this.store.save(payload, this.editing()?.id);

    if (outcome.ok) {
      this.dialogOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'GRANTS.MSG.project_saved'));
    } else {
      this.dialogError.set(errorText(outcome, (key, params) => this.i18n.translate(key, params)));
    }
  }

  protected async remove(project: GrProject): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.remove(project.id), 'GRANTS.MSG.project_deleted'),
    );
  }
}
