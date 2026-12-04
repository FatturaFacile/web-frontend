import { Component, computed, inject, linkedSignal, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  QI_DISCIPLINES,
  QiActionPayload,
  QiDiscipline,
  QiEightD,
  QiFishboneCategory,
  QiProblemDescription,
  QiVerifyPayload,
  QiWhy,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ActionChange, EightDTasksComponent } from './eight-d-tasks.component';
import { EightDStore } from './eight-d.store';
import { FiveWhysEditorComponent } from './five-whys-editor.component';
import { IshikawaEditorComponent } from './ishikawa-editor.component';
import { QiErrorComponent } from './qi-error.component';
import {
  actionsOfKind,
  disciplineIndex,
  disciplinePhase,
  ishikawaOf,
  nextDiscipline,
  normaliseIshikawa,
  normaliseProblem,
  normaliseWhys,
  PROBLEM_FIELDS,
  QiOutcome,
  QUALITY_INSPECTION_MODULE,
  rootCauseOf,
  severityColor,
} from './quality-inspection.util';
import { ReferenceStore } from './reference.store';

interface EightDForm {
  title: string;
  lead: string | null;
  team: string[];
  problem: Record<keyof QiProblemDescription, string>;
  whys: QiWhy[];
  ishikawa: Record<QiFishboneCategory, string[]>;
  root_cause_summary: string;
  implementation_notes: string;
  validation_notes: string;
  systemic_notes: string;
  effectiveness_check_date: string;
}

function formOf(eightD: QiEightD | null): EightDForm {
  const problem = normaliseProblem(eightD?.problem_description) as Record<
    keyof QiProblemDescription,
    string
  >;

  return {
    title: eightD?.title ?? '',
    lead: eightD?.lead_owner_id ?? null,
    team: [...(eightD?.team_member_ids ?? [])],
    problem,
    whys: (eightD?.five_whys ?? []).map((row) => ({
      why: row.why ?? '',
      answer: row.answer ?? '',
    })),
    ishikawa: ishikawaOf(eightD?.ishikawa),
    root_cause_summary: eightD?.root_cause_summary ?? '',
    implementation_notes: eightD?.implementation_notes ?? '',
    validation_notes: eightD?.validation_notes ?? '',
    systemic_notes: eightD?.systemic_notes ?? '',
    effectiveness_check_date: eightD?.effectiveness_check_date?.slice(0, 10) ?? '',
  };
}

/**
 * The 8D workspace of one investigation: the stepper D1 to D8 and one tab per discipline - D1 team and lead, D2 the 5W2H
 * problem, D3 containment tasks, D4 the 5 Whys chain and the Ishikawa 6M, D5 corrective tasks, D6 validation, D7 preventive
 * tasks with the systemic notes and the effectiveness check date, D8 the verification sign-off.
 */
@Component({
  selector: 'app-qi-eight-d-workspace',
  imports: [
    EightDTasksComponent,
    FiveWhysEditorComponent,
    FormsModule,
    IshikawaEditorComponent,
    NzButtonModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    QiErrorComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [EightDStore],
  styleUrl: './quality-inspection.scss',
  template: `
    <app-page-header
      [title]="(store.current()?.number ?? '') + ' · ' + ('PAGE_TITLE.QI_EIGHT_D' | translate)"
      [subtitle]="store.current()?.title ?? ''"
    ></app-page-header>

    <p>
      <a nz-button [routerLink]="['/quality/eight-d']">{{ 'QI.A.back_to_board' | translate }}</a>
    </p>

    <app-qi-error [errorKey]="store.error()"></app-qi-error>
    <app-qi-error [outcome]="feedback()" (dismiss)="feedback.set(null)"></app-qi-error>

    <nz-spin [nzSpinning]="store.loadingCurrent()">
      @if (store.current(); as eightD) {
        <div class="toolbar">
          <nz-tag [nzColor]="eightD.status === 'closed' ? 'green' : 'blue'">{{
            'QI.V.' + eightD.status | translate
          }}</nz-tag>
          @for (ncr of eightD.ncrs ?? []; track ncr.id) {
            <a [routerLink]="['/quality/ncrs']" [queryParams]="{ ncr: ncr.id }">
              <nz-tag [nzColor]="severityColor(ncr.severity)"
                >{{ ncr.number }} · {{ ncr.title }}</nz-tag
              >
            </a>
          }
          <span class="spacer"></span>
          @if (canEdit()) {
            <button
              nz-button
              type="button"
              data-test="save"
              [nzLoading]="store.saving()"
              (click)="save()"
            >
              {{ 'QI.A.save' | translate }}
            </button>
            @if (nextOf(eightD.current_discipline); as next) {
              <button
                nz-button
                nzType="primary"
                type="button"
                data-test="advance"
                [nzLoading]="store.saving()"
                nz-popconfirm
                [nzPopconfirmTitle]="'QI.M.confirm_advance' | translate"
                (nzOnConfirm)="advance()"
              >
                {{ 'QI.A.advance_discipline' | translate }} →
                {{ 'QI.DISCIPLINE.' + next | translate }}
              </button>
            }
          }
        </div>

        <div class="stepper" role="list" data-test="stepper">
          @for (discipline of disciplines; track discipline) {
            <div
              class="step"
              role="listitem"
              [class.done]="phase(discipline, eightD) === 'done'"
              [class.current]="phase(discipline, eightD) === 'current'"
              [attr.data-phase]="phase(discipline, eightD)"
              [attr.aria-current]="phase(discipline, eightD) === 'current' ? 'step' : null"
            >
              {{ 'QI.DISCIPLINE.' + discipline | translate }}
            </div>
          }
        </div>

        <nz-tabs [nzSelectedIndex]="tab()" (nzSelectedIndexChange)="tab.set($event)">
          <!-- D1 -->
          <nz-tab [nzTitle]="'QI.DISCIPLINE.d1' | translate">
            <ng-template nz-tab>
              <div class="form-grid">
                <label class="field full" for="qi-8d-title-edit">
                  <span>{{ 'QI.F.title' | translate }}</span>
                  <input
                    nz-input
                    id="qi-8d-title-edit"
                    maxlength="190"
                    [disabled]="!canEdit()"
                    [ngModel]="form().title"
                    (ngModelChange)="patch({ title: $event })"
                  />
                </label>
                <label class="field" for="qi-8d-lead-edit">
                  <span>{{ 'QI.F.lead_owner' | translate }}</span>
                  <nz-select
                    nzId="qi-8d-lead-edit"
                    nzShowSearch
                    nzAllowClear
                    [nzDisabled]="!canEdit()"
                    [ngModel]="form().lead"
                    (ngModelChange)="patch({ lead: $event })"
                  >
                    @for (member of reference.members(); track member.id) {
                      <nz-option [nzValue]="member.id" [nzLabel]="member.label"></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="qi-8d-team-edit">
                  <span>{{ 'QI.F.team' | translate }}</span>
                  <nz-select
                    nzId="qi-8d-team-edit"
                    nzMode="multiple"
                    nzShowSearch
                    [nzDisabled]="!canEdit()"
                    [ngModel]="form().team"
                    (ngModelChange)="patch({ team: $event })"
                  >
                    @for (member of reference.members(); track member.id) {
                      <nz-option [nzValue]="member.id" [nzLabel]="member.label"></nz-option>
                    }
                  </nz-select>
                </label>
              </div>
              @if (canEdit() && linkable().length > 0) {
                <div class="toolbar">
                  <label class="field wide" for="qi-8d-link-ncr">
                    <span>{{ 'QI.F.link_ncr' | translate }}</span>
                    <nz-select
                      nzId="qi-8d-link-ncr"
                      nzShowSearch
                      nzAllowClear
                      [ngModel]="linkNcrId()"
                      (ngModelChange)="linkNcrId.set($event)"
                    >
                      @for (ncr of linkable(); track ncr.id) {
                        <nz-option
                          [nzValue]="ncr.id"
                          [nzLabel]="ncr.number + ' · ' + ncr.title"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                  <button
                    nz-button
                    type="button"
                    data-test="link-ncr"
                    [disabled]="linkNcrId() === null"
                    (click)="linkNcr()"
                  >
                    {{ 'QI.A.link_ncr' | translate }}
                  </button>
                </div>
              }
            </ng-template>
          </nz-tab>

          <!-- D2 -->
          <nz-tab [nzTitle]="'QI.DISCIPLINE.d2' | translate">
            <ng-template nz-tab>
              <div class="form-grid" data-test="problem">
                @for (field of problemFields; track field) {
                  <label class="field" [attr.for]="'qi-8d-problem-' + field">
                    <span>{{ 'QI.F.problem_' + field | translate }}</span>
                    <textarea
                      nz-input
                      rows="2"
                      maxlength="1000"
                      [id]="'qi-8d-problem-' + field"
                      [attr.data-test]="'problem-' + field"
                      [disabled]="!canEdit()"
                      [ngModel]="form().problem[field]"
                      (ngModelChange)="patchProblem(field, $event)"
                    ></textarea>
                  </label>
                }
              </div>
            </ng-template>
          </nz-tab>

          <!-- D3 -->
          <nz-tab [nzTitle]="'QI.DISCIPLINE.d3' | translate">
            <ng-template nz-tab>
              <app-qi-eight-d-tasks
                kind="containment"
                [actions]="actionsOf(eightD, 'containment')"
                [members]="reference.members()"
                [readonly]="!canEdit()"
                (add)="addAction(eightD, $event)"
                (taskChange)="changeAction(eightD, $event)"
                (remove)="removeAction(eightD, $event)"
              ></app-qi-eight-d-tasks>
            </ng-template>
          </nz-tab>

          <!-- D4 -->
          <nz-tab [nzTitle]="'QI.DISCIPLINE.d4' | translate">
            <ng-template nz-tab>
              <h4 class="section-title">{{ 'QI.S.five_whys' | translate }}</h4>
              <app-qi-five-whys
                [whys]="form().whys"
                [readonly]="!canEdit()"
                (whysChange)="patch({ whys: $event })"
              ></app-qi-five-whys>
              <h4 class="section-title">{{ 'QI.S.ishikawa' | translate }}</h4>
              <app-qi-ishikawa
                [ishikawa]="form().ishikawa"
                [readonly]="!canEdit()"
                (ishikawaChange)="patch({ ishikawa: $event })"
              ></app-qi-ishikawa>
              <label class="field full" for="qi-8d-root-cause">
                <span>{{ 'QI.F.root_cause_summary' | translate }}</span>
                <textarea
                  nz-input
                  id="qi-8d-root-cause"
                  rows="3"
                  maxlength="4000"
                  data-test="root-cause-summary"
                  [disabled]="!canEdit()"
                  [ngModel]="form().root_cause_summary"
                  (ngModelChange)="patch({ root_cause_summary: $event })"
                ></textarea>
              </label>
              @if (canEdit() && chainRootCause(); as cause) {
                <p>
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="use-root-cause"
                    (click)="patch({ root_cause_summary: cause })"
                  >
                    {{ 'QI.A.use_chain_root_cause' | translate }}
                  </button>
                </p>
              }
            </ng-template>
          </nz-tab>

          <!-- D5 -->
          <nz-tab [nzTitle]="'QI.DISCIPLINE.d5' | translate">
            <ng-template nz-tab>
              <app-qi-eight-d-tasks
                kind="corrective"
                [actions]="actionsOf(eightD, 'corrective')"
                [members]="reference.members()"
                [readonly]="!canEdit()"
                (add)="addAction(eightD, $event)"
                (taskChange)="changeAction(eightD, $event)"
                (remove)="removeAction(eightD, $event)"
              ></app-qi-eight-d-tasks>
              <label class="field full" for="qi-8d-implementation">
                <span>{{ 'QI.F.implementation_notes' | translate }}</span>
                <textarea
                  nz-input
                  id="qi-8d-implementation"
                  rows="3"
                  maxlength="4000"
                  [disabled]="!canEdit()"
                  [ngModel]="form().implementation_notes"
                  (ngModelChange)="patch({ implementation_notes: $event })"
                ></textarea>
              </label>
            </ng-template>
          </nz-tab>

          <!-- D6 -->
          <nz-tab [nzTitle]="'QI.DISCIPLINE.d6' | translate">
            <ng-template nz-tab>
              <label class="field full" for="qi-8d-validation">
                <span>{{ 'QI.F.validation_notes' | translate }}</span>
                <textarea
                  nz-input
                  id="qi-8d-validation"
                  rows="5"
                  maxlength="4000"
                  [disabled]="!canEdit()"
                  [ngModel]="form().validation_notes"
                  (ngModelChange)="patch({ validation_notes: $event })"
                ></textarea>
              </label>
            </ng-template>
          </nz-tab>

          <!-- D7 -->
          <nz-tab [nzTitle]="'QI.DISCIPLINE.d7' | translate">
            <ng-template nz-tab>
              <app-qi-eight-d-tasks
                kind="preventive"
                [actions]="actionsOf(eightD, 'preventive')"
                [members]="reference.members()"
                [readonly]="!canEdit()"
                (add)="addAction(eightD, $event)"
                (taskChange)="changeAction(eightD, $event)"
                (remove)="removeAction(eightD, $event)"
              ></app-qi-eight-d-tasks>
              <div class="form-grid">
                <label class="field full" for="qi-8d-systemic">
                  <span>{{ 'QI.F.systemic_notes' | translate }}</span>
                  <textarea
                    nz-input
                    id="qi-8d-systemic"
                    rows="4"
                    maxlength="4000"
                    [disabled]="!canEdit()"
                    [ngModel]="form().systemic_notes"
                    (ngModelChange)="patch({ systemic_notes: $event })"
                  ></textarea>
                </label>
                <label class="field" for="qi-8d-effectiveness-date">
                  <span>{{ 'QI.F.effectiveness_check_date' | translate }}</span>
                  <input
                    nz-input
                    id="qi-8d-effectiveness-date"
                    type="date"
                    data-test="effectiveness-date"
                    [disabled]="!canEdit()"
                    [ngModel]="form().effectiveness_check_date"
                    (ngModelChange)="patch({ effectiveness_check_date: $event })"
                  />
                </label>
              </div>
            </ng-template>
          </nz-tab>

          <!-- D8 -->
          <nz-tab [nzTitle]="'QI.DISCIPLINE.d8' | translate">
            <ng-template nz-tab>
              @if (eightD.verification_outcome !== 'pending') {
                <p data-test="verification-result">
                  <nz-tag
                    [nzColor]="eightD.verification_outcome === 'effective' ? 'green' : 'orange'"
                    >{{ 'QI.V.' + eightD.verification_outcome | translate }}</nz-tag
                  >
                  {{ eightD.verification_notes }}
                </p>
              }
              @if (canVerify(eightD)) {
                <div class="form-grid">
                  <label class="field" for="qi-8d-outcome">
                    <span>{{ 'QI.F.verification_outcome' | translate }}</span>
                    <nz-select
                      nzId="qi-8d-outcome"
                      [ngModel]="outcome()"
                      (ngModelChange)="outcome.set($event)"
                    >
                      <nz-option
                        nzValue="effective"
                        [nzLabel]="'QI.V.effective' | translate"
                      ></nz-option>
                      <nz-option
                        nzValue="not_effective"
                        [nzLabel]="'QI.V.not_effective' | translate"
                      ></nz-option>
                    </nz-select>
                  </label>
                  <label class="field full" for="qi-8d-verification-notes">
                    <span>{{ 'QI.F.verification_notes' | translate }}</span>
                    <textarea
                      nz-input
                      id="qi-8d-verification-notes"
                      rows="4"
                      maxlength="4000"
                      [ngModel]="verificationNotes()"
                      (ngModelChange)="verificationNotes.set($event)"
                    ></textarea>
                  </label>
                </div>
                <p class="muted">{{ 'QI.HINT.verification' | translate }}</p>
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  data-test="verify"
                  [nzLoading]="store.saving()"
                  (click)="verify(eightD)"
                >
                  {{ 'QI.A.sign_off' | translate }}
                </button>
              } @else if (eightD.signed_off_at) {
                <p class="muted">
                  {{ 'QI.F.signed_off_at' | translate }}: {{ eightD.signed_off_at }}
                </p>
              } @else {
                <p class="muted">{{ 'QI.HINT.verification_locked' | translate }}</p>
              }
            </ng-template>
          </nz-tab>
        </nz-tabs>
      }
    </nz-spin>
  `,
})
export class EightDWorkspaceComponent implements OnInit {
  protected readonly store = inject(EightDStore);
  protected readonly reference = inject(ReferenceStore);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(QUALITY_INSPECTION_MODULE);
  protected readonly disciplines = QI_DISCIPLINES;
  protected readonly problemFields = PROBLEM_FIELDS;
  protected readonly severityColor = severityColor;
  protected readonly phase = (discipline: QiDiscipline, eightD: QiEightD) =>
    disciplinePhase(discipline, eightD.current_discipline, eightD.status);
  protected readonly nextOf = nextDiscipline;
  protected readonly actionsOf = actionsOfKind;

  protected readonly feedback = signal<QiOutcome | null>(null);
  protected readonly tab = signal(0);
  protected readonly linkNcrId = signal<string | null>(null);
  protected readonly outcome = signal<QiVerifyPayload['outcome']>('effective');
  protected readonly verificationNotes = signal('');

  /** What is being edited; it resets to the investigation only when another one is opened, not after every write. */
  protected readonly form = linkedSignal<string | undefined, EightDForm>({
    source: () => this.store.current()?.id,
    computation: () => formOf(this.store.current()),
  });
  protected readonly canEdit = computed(() => {
    const current = this.store.current();

    return (
      this.canWrite &&
      current !== null &&
      current.status !== 'closed' &&
      current.status !== 'cancelled'
    );
  });
  protected readonly chainRootCause = computed(() => rootCauseOf(this.form().whys));
  protected readonly linkable = computed(() => {
    const linked = new Set((this.store.current()?.ncrs ?? []).map((ncr) => ncr.id));

    return this.store.linkableNcrs().filter((ncr) => !linked.has(ncr.id));
  });

  ngOnInit(): void {
    void this.reference.loadMembers();
    void this.load(this.route.snapshot.paramMap.get('id') ?? '');
  }

  private async load(id: string): Promise<void> {
    await this.store.open(id);
    const current = this.store.current();
    if (current !== null) {
      this.tab.set(disciplineIndex(current.current_discipline));
      if (this.canWrite) {
        void this.store.loadLinkableNcrs();
      }
    }
  }

  protected patch(change: Partial<EightDForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected patchProblem(field: keyof QiProblemDescription, value: string): void {
    this.form.update((form) => ({ ...form, problem: { ...form.problem, [field]: value } }));
  }

  protected canVerify(eightD: QiEightD): boolean {
    return (
      this.canWrite &&
      eightD.current_discipline === 'd8' &&
      eightD.status !== 'closed' &&
      eightD.status !== 'cancelled'
    );
  }

  // --- Writes ---

  protected async save(): Promise<boolean> {
    const current = this.store.current();
    if (current === null) {
      return false;
    }
    const form = this.form();
    const text = (value: string): string | null => (value.trim() === '' ? null : value.trim());
    const outcome = await this.store.update(current.id, {
      title: form.title.trim() === '' ? current.title : form.title.trim(),
      lead_owner_id: form.lead,
      team_member_ids: form.team,
      problem_description: normaliseProblem(form.problem),
      five_whys: normaliseWhys(form.whys),
      ishikawa: normaliseIshikawa(form.ishikawa),
      root_cause_summary: text(form.root_cause_summary),
      implementation_notes: text(form.implementation_notes),
      validation_notes: text(form.validation_notes),
      systemic_notes: text(form.systemic_notes),
      effectiveness_check_date:
        form.effectiveness_check_date === '' ? null : form.effectiveness_check_date,
    });

    return this.report(outcome, 'QI.M.saved');
  }

  /** Moves to the next discipline once the content of the current one is saved; the API refuses an incomplete one. */
  protected async advance(): Promise<void> {
    const current = this.store.current();
    if (current === null || !(await this.save())) {
      return;
    }
    if (this.report(await this.store.advance(current.id), 'QI.M.discipline_advanced')) {
      const next = this.store.current();
      if (next !== null) {
        this.tab.set(disciplineIndex(next.current_discipline));
      }
    }
  }

  protected async addAction(eightD: QiEightD, payload: QiActionPayload): Promise<void> {
    this.report(await this.store.addAction(eightD.id, payload), 'QI.M.task_added');
  }

  protected async changeAction(eightD: QiEightD, change: ActionChange): Promise<void> {
    this.report(await this.store.updateAction(eightD.id, change.id, change.payload), 'QI.M.saved');
  }

  protected async removeAction(eightD: QiEightD, actionId: string): Promise<void> {
    this.report(await this.store.removeAction(eightD.id, actionId), 'QI.M.task_removed');
  }

  protected async linkNcr(): Promise<void> {
    const current = this.store.current();
    const ncrId = this.linkNcrId();
    if (current === null || ncrId === null) {
      return;
    }
    if (this.report(await this.store.linkNcr(current.id, ncrId), 'QI.M.ncr_linked')) {
      this.linkNcrId.set(null);
    }
  }

  protected async verify(eightD: QiEightD): Promise<void> {
    const notes = this.verificationNotes().trim();
    const ok = this.report(
      await this.store.verify(eightD.id, {
        outcome: this.outcome(),
        notes: notes === '' ? null : notes,
      }),
      this.outcome() === 'effective'
        ? 'QI.M.verification_effective'
        : 'QI.M.verification_not_effective',
    );
    if (ok) {
      this.verificationNotes.set('');
      const current = this.store.current();
      if (current !== null) {
        this.tab.set(disciplineIndex(current.current_discipline));
      }
    }
  }

  /** Shows the success toast or the refusal; answers whether the write succeeded. */
  private report(outcome: QiOutcome, successKey: string): boolean {
    if (outcome.ok) {
      this.feedback.set(null);
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.feedback.set(outcome);
    }

    return outcome.ok;
  }
}
