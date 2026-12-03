import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { UniGraduatePayload, UniSupplementSection, UniThesis, UniThesisPayload } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { UniCareerPickerComponent } from './university-career-picker.component';
import { UniFeedbackComponent } from './university-feedback.component';
import { UniGraduationStore, UniPersonaStore } from './university.stores';
import {
  blankToNull,
  feedbackOf,
  isPdfFile,
  PLAGIARISM_MAX_SIMILARITY,
  plagiarismColor,
  plagiarismLevel,
  sectionTitle,
  supplementValueLines,
  textOf,
  UniFeedback,
} from './university.util';

export type SupplementLanguage = 'it' | 'de' | 'fr';

export interface ThesisDraft {
  thesis_title: string;
  co_supervisor_name: string;
}

export interface GraduateDraft {
  graduation_date: string;
  commission_bonus_points: number | null;
  commission_laude: boolean;
  primary_language: SupplementLanguage;
  virtual_stamp_duty_auth: string;
  thesis_grade: number | null;
}

export function thesisPayloadOf(draft: ThesisDraft): UniThesisPayload | null {
  const title = draft.thesis_title.trim();
  if (title === '') {
    return null;
  }
  return { thesis_title: title, co_supervisor_name: blankToNull(draft.co_supervisor_name.trim()) };
}

export function graduatePayloadOf(draft: GraduateDraft): UniGraduatePayload | null {
  if (
    draft.graduation_date === '' ||
    (draft.commission_bonus_points !== null && draft.commission_bonus_points < 0)
  ) {
    return null;
  }
  return {
    graduation_date: draft.graduation_date,
    commission_bonus_points: draft.commission_bonus_points ?? 0,
    commission_laude: draft.commission_laude,
    primary_language: draft.primary_language,
    virtual_stamp_duty_auth: blankToNull(draft.virtual_stamp_duty_auth.trim()),
    thesis_grade: draft.thesis_grade,
  };
}

/** The actions open on a thesis in each stage of the graduation flow. */
export function thesisActions(
  thesis: Pick<UniThesis, 'status' | 'plagiarism_similarity_score' | 'has_pdfa'>,
  max = PLAGIARISM_MAX_SIMILARITY,
): string[] {
  switch (thesis.status) {
    case 'requested':
      return ['approve'];
    case 'supervisor_approved':
      return [
        'plagiarism',
        ...(thesis.plagiarism_similarity_score !== null && thesis.plagiarism_similarity_score <= max
          ? ['deposit']
          : []),
      ];
    case 'deposited':
      return ['plagiarism', 'schedule'];
    case 'scheduled':
      return ['graduate'];
    default:
      return [];
  }
}

/** Thesis flow, graduation, bilingual Diploma Supplement and Open Badge. */
@Component({
  selector: 'app-uni-graduation',
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    UniCareerPickerComponent,
    UniFeedbackComponent,
  ],
  providers: [UniGraduationStore],
  styleUrl: './university.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.UNIVERSITY_GRADUATION' | translate"
      [subtitle]="'UNI.UI.graduation.subtitle' | translate"
    ></app-page-header>
    <div class="toolbar">
      <app-uni-career-picker></app-uni-career-picker>
      <span class="spacer"></span>
      @if (persona.careerId() !== null) {
        <button
          nz-button
          nzType="primary"
          data-test="request-thesis"
          (click)="thesisOpen.set(true)"
        >
          {{ 'UNI.UI.graduation.request' | translate }}
        </button>
      }
    </div>
    <app-uni-feedback [feedback]="feedback()" (dismissed)="feedback.set(null)"></app-uni-feedback>

    <nz-table
      #table
      nzSize="small"
      data-test="theses"
      [nzFrontPagination]="false"
      [nzData]="theses()"
      [nzLoading]="store.loading()"
    >
      <thead>
        <tr>
          <th>{{ 'UNI.UI.graduation.title' | translate }}</th>
          <th>{{ 'UNI.UI.field.status' | translate }}</th>
          <th>{{ 'UNI.UI.graduation.plagiarism' | translate }}</th>
          <th>{{ 'UNI.UI.graduation.session' | translate }}</th>
          <th>{{ 'UNI.UI.graduation.finalGrade' | translate }}</th>
          <th>{{ 'UNI.UI.field.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (thesis of table.data; track thesis.id) {
          <tr [attr.data-test]="'thesis-' + thesis.id">
            <td>
              {{ thesis.thesis_title }}
              @if (thesis.co_supervisor_name !== null) {
                <span class="hint">{{ thesis.co_supervisor_name }}</span>
              }
            </td>
            <td>
              <nz-tag>{{ 'UNI.V.THESIS_STATUS.' + thesis.status | translate }}</nz-tag>
            </td>
            <td>
              @if (thesis.plagiarism_similarity_score !== null) {
                <nz-tag data-test="plagiarism-badge" [nzColor]="color(thesis)"
                  >{{ thesis.plagiarism_similarity_score }}% / {{ maxSimilarity }}%</nz-tag
                >
              } @else {
                <span class="hint">—</span>
              }
            </td>
            <td>{{ thesis.graduation_session_date ?? '—' }}</td>
            <td>{{ thesis.final_grade_display ?? '—' }}</td>
            <td>
              <div class="row-actions">
                @for (action of actionsOf(thesis); track action) {
                  <button
                    nz-button
                    nzSize="small"
                    [attr.data-test]="action + '-' + thesis.id"
                    (click)="act(action, thesis)"
                  >
                    {{ 'UNI.UI.graduation.action.' + action | translate }}
                  </button>
                }
                @if (thesis.status === 'graduated') {
                  <button
                    nz-button
                    nzSize="small"
                    [attr.data-test]="'supplement-' + thesis.id"
                    (click)="openSupplement(thesis)"
                  >
                    {{ 'UNI.UI.graduation.supplement' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    [attr.data-test]="'badge-' + thesis.id"
                    (click)="downloadBadge(thesis)"
                  >
                    {{ 'UNI.UI.graduation.openBadge' | translate }}
                  </button>
                }
              </div>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="thesisOpen()"
      [nzTitle]="'UNI.UI.graduation.request' | translate"
      [nzFooter]="thesisFooter"
      (nzOnCancel)="thesisOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <label class="field" for="uni-th-title"
          ><span>{{ 'UNI.UI.graduation.title' | translate }}</span
          ><input
            nz-input
            id="uni-th-title"
            data-test="th-title"
            [ngModel]="thesisDraft().thesis_title"
            (ngModelChange)="patchThesis({ thesis_title: $event })"
        /></label>
        <label class="field" for="uni-th-co"
          ><span>{{ 'UNI.UI.graduation.coSupervisor' | translate }}</span
          ><input
            nz-input
            id="uni-th-co"
            [ngModel]="thesisDraft().co_supervisor_name"
            (ngModelChange)="patchThesis({ co_supervisor_name: $event })"
        /></label>
      </ng-container>
    </nz-modal>
    <ng-template #thesisFooter>
      <button nz-button (click)="thesisOpen.set(false)">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="th-save"
        [disabled]="thesisPayload() === null"
        (click)="requestThesis()"
      >
        {{ 'UNI.UI.action.save' | translate }}
      </button>
    </ng-template>

    <nz-modal
      [nzVisible]="plagiarismTarget() !== null"
      [nzTitle]="'UNI.UI.graduation.plagiarism' | translate"
      [nzFooter]="plagiarismFooter"
      (nzOnCancel)="plagiarismTarget.set(null)"
    >
      <ng-container *nzModalContent>
        <p class="hint">
          {{ 'UNI.UI.graduation.plagiarismHint' | translate: { max: maxSimilarity } }}
        </p>
        <label class="field" for="uni-pl-score"
          ><span>{{ 'UNI.UI.graduation.similarity' | translate }}</span
          ><input
            nz-input
            id="uni-pl-score"
            data-test="pl-score"
            type="number"
            min="0"
            max="100"
            step="0.1"
            [ngModel]="score()"
            (ngModelChange)="score.set($event)"
        /></label>
      </ng-container>
    </nz-modal>
    <ng-template #plagiarismFooter>
      <button nz-button (click)="plagiarismTarget.set(null)">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="pl-save"
        [disabled]="score() === null || score()! < 0 || score()! > 100"
        (click)="recordPlagiarism()"
      >
        {{ 'UNI.UI.action.save' | translate }}
      </button>
    </ng-template>

    <nz-modal
      [nzVisible]="depositTarget() !== null"
      [nzTitle]="'UNI.UI.graduation.deposit' | translate"
      [nzFooter]="depositFooter"
      (nzOnCancel)="depositTarget.set(null)"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'UNI.UI.graduation.depositHint' | translate }}</p>
        <label class="field" for="uni-dep-file"
          ><span>PDF/A</span
          ><input
            id="uni-dep-file"
            data-test="dep-file"
            type="file"
            accept="application/pdf,.pdf"
            (change)="pickFile($event)"
        /></label>
      </ng-container>
    </nz-modal>
    <ng-template #depositFooter>
      <button nz-button (click)="depositTarget.set(null)">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="dep-save"
        [disabled]="file() === null"
        (click)="deposit()"
      >
        {{ 'UNI.UI.graduation.action.deposit' | translate }}
      </button>
    </ng-template>

    <nz-modal
      [nzVisible]="scheduleTarget() !== null"
      [nzTitle]="'UNI.UI.graduation.action.schedule' | translate"
      [nzFooter]="scheduleFooter"
      (nzOnCancel)="scheduleTarget.set(null)"
    >
      <ng-container *nzModalContent>
        <label class="field" for="uni-sch-date"
          ><span>{{ 'UNI.UI.graduation.session' | translate }}</span
          ><input
            nz-input
            id="uni-sch-date"
            data-test="sch-date"
            type="date"
            [ngModel]="sessionDate()"
            (ngModelChange)="sessionDate.set($event)"
        /></label>
      </ng-container>
    </nz-modal>
    <ng-template #scheduleFooter>
      <button nz-button (click)="scheduleTarget.set(null)">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="sch-save"
        [disabled]="sessionDate() === ''"
        (click)="schedule()"
      >
        {{ 'UNI.UI.action.save' | translate }}
      </button>
    </ng-template>

    <nz-modal
      [nzVisible]="graduateTarget() !== null"
      [nzTitle]="'UNI.UI.graduation.action.graduate' | translate"
      [nzFooter]="graduateFooter"
      (nzOnCancel)="graduateTarget.set(null)"
    >
      <ng-container *nzModalContent>
        <app-uni-feedback [feedback]="modalFeedback()"></app-uni-feedback>
        <div class="form-grid">
          <label class="field" for="uni-gr-date"
            ><span>{{ 'UNI.UI.graduation.date' | translate }}</span
            ><input
              nz-input
              id="uni-gr-date"
              type="date"
              data-test="gr-date"
              [ngModel]="graduateDraft().graduation_date"
              (ngModelChange)="patchGraduate({ graduation_date: $event })"
          /></label>
          <label class="field" for="uni-gr-bonus"
            ><span>{{ 'UNI.UI.graduation.bonus' | translate }}</span
            ><input
              nz-input
              id="uni-gr-bonus"
              type="number"
              min="0"
              step="0.5"
              [ngModel]="graduateDraft().commission_bonus_points"
              (ngModelChange)="patchGraduate({ commission_bonus_points: $event })"
          /></label>
          <label class="field" for="uni-gr-thesis"
            ><span>{{ 'UNI.UI.graduation.thesisGrade' | translate }}</span
            ><input
              nz-input
              id="uni-gr-thesis"
              type="number"
              step="0.5"
              [ngModel]="graduateDraft().thesis_grade"
              (ngModelChange)="patchGraduate({ thesis_grade: $event })"
          /></label>
          <label class="field" for="uni-gr-lang">
            <span>{{ 'UNI.UI.graduation.language' | translate }}</span>
            <nz-select
              nzId="uni-gr-lang"
              [ngModel]="graduateDraft().primary_language"
              (ngModelChange)="patchGraduate({ primary_language: $event })"
            >
              @for (item of languages; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'UNI.UI.graduation.lang.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="uni-gr-stamp"
            ><span>{{ 'UNI.UI.graduation.stampDuty' | translate }}</span
            ><input
              nz-input
              id="uni-gr-stamp"
              [ngModel]="graduateDraft().virtual_stamp_duty_auth"
              (ngModelChange)="patchGraduate({ virtual_stamp_duty_auth: $event })"
          /></label>
          <label class="field" for="uni-gr-laude"
            ><span>{{ 'UNI.UI.graduation.laude' | translate }}</span
            ><input
              id="uni-gr-laude"
              type="checkbox"
              data-test="gr-laude"
              [ngModel]="graduateDraft().commission_laude"
              (ngModelChange)="patchGraduate({ commission_laude: $event })"
          /></label>
        </div>
      </ng-container>
    </nz-modal>
    <ng-template #graduateFooter>
      <button nz-button (click)="graduateTarget.set(null)">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="gr-save"
        [disabled]="graduatePayload() === null"
        (click)="graduate()"
      >
        {{ 'UNI.UI.graduation.action.graduate' | translate }}
      </button>
    </ng-template>

    <nz-modal
      [nzVisible]="store.supplement() !== null"
      [nzTitle]="'UNI.UI.graduation.supplement' | translate"
      [nzFooter]="supplementFooter"
      nzWidth="900px"
      (nzOnCancel)="store.closeSupplement()"
    >
      <ng-container *nzModalContent>
        @if (store.supplement(); as supplement) {
          <div data-test="supplement-preview">
            @for (section of supplement.sections; track section.section) {
              <h4 class="section-title">{{ title(section, supplement.primary_language) }}</h4>
              @if (supplement.secondary_language !== supplement.primary_language) {
                <p class="hint">{{ title(section, supplement.secondary_language) }}</p>
              }
              <nz-table
                nzSize="small"
                [nzShowPagination]="false"
                [nzFrontPagination]="false"
                [nzData]="section.fields"
              >
                <tbody>
                  @for (field of section.fields; track field.key) {
                    <tr>
                      <td>
                        {{ label(field.label, supplement.primary_language) }}
                        @if (supplement.secondary_language !== supplement.primary_language) {
                          <span class="hint">{{
                            label(field.label, supplement.secondary_language)
                          }}</span>
                        }
                      </td>
                      <td>
                        @for (
                          line of lines(
                            field.value,
                            supplement.primary_language,
                            supplement.secondary_language
                          );
                          track $index
                        ) {
                          <div>{{ line }}</div>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
            <p class="hint" data-test="supplement-hash">
              {{ 'UNI.UI.graduation.credentialHash' | translate }}:
              {{ supplement.verifiable_credential_hash }}
            </p>
          </div>
        }
      </ng-container>
    </nz-modal>
    <ng-template #supplementFooter>
      <button nz-button (click)="store.closeSupplement()">
        {{ 'UNI.UI.action.close' | translate }}
      </button>
      <button
        nz-button
        data-test="supplement-html"
        [disabled]="supplementThesisId() === null"
        (click)="downloadHtml()"
      >
        {{ 'UNI.UI.graduation.downloadHtml' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="supplement-badge"
        [disabled]="supplementThesisId() === null"
        (click)="downloadBadgeOfSupplement()"
      >
        {{ 'UNI.UI.graduation.openBadge' | translate }}
      </button>
    </ng-template>
  `,
})
export class UniGraduationComponent {
  protected readonly store = inject(UniGraduationStore);
  protected readonly persona = inject(UniPersonaStore);
  protected readonly maxSimilarity = PLAGIARISM_MAX_SIMILARITY;
  protected readonly languages: SupplementLanguage[] = ['it', 'de', 'fr'];
  protected readonly feedback = signal<UniFeedback | null>(null);
  protected readonly modalFeedback = signal<UniFeedback | null>(null);

  protected readonly theses = computed(() => {
    const careerId = this.persona.careerId();
    return careerId === null ? this.store.queue() : (this.store.graduation()?.theses ?? []);
  });

  protected readonly thesisOpen = signal(false);
  protected readonly thesisDraft = signal<ThesisDraft>({
    thesis_title: '',
    co_supervisor_name: '',
  });
  protected readonly thesisPayload = computed(() => thesisPayloadOf(this.thesisDraft()));

  protected readonly plagiarismTarget = signal<UniThesis | null>(null);
  protected readonly score = signal<number | null>(null);

  protected readonly depositTarget = signal<UniThesis | null>(null);
  protected readonly file = signal<File | null>(null);

  protected readonly scheduleTarget = signal<UniThesis | null>(null);
  protected readonly sessionDate = signal('');

  protected readonly graduateTarget = signal<UniThesis | null>(null);
  protected readonly graduateDraft = signal<GraduateDraft>(newGraduateDraft());
  protected readonly graduatePayload = computed(() => graduatePayloadOf(this.graduateDraft()));

  protected readonly supplementThesisId = signal<string | null>(null);

  constructor() {
    void this.persona.load();
    effect(() => {
      const careerId = this.persona.careerId();
      const loaded = this.persona.loaded();
      const registrar = this.persona.registrar();
      if (loaded) {
        untracked(() => {
          void this.store.load(careerId);
          if (careerId === null && registrar) {
            void this.store.loadQueue();
          }
        });
      }
    });
  }

  protected color(thesis: UniThesis): string {
    return plagiarismColor(plagiarismLevel(thesis.plagiarism_similarity_score));
  }

  protected actionsOf(thesis: UniThesis): string[] {
    const staff = this.persona.staff();
    return thesisActions(thesis).filter(
      (action) => staff || action === 'plagiarism' || action === 'deposit',
    );
  }

  protected title(section: UniSupplementSection, language: string): string {
    return sectionTitle(section, language);
  }

  protected label(map: Record<string, string>, language: string): string {
    return textOf(map, language);
  }

  protected lines(value: unknown, primary: string, secondary: string): string[] {
    return supplementValueLines(value, primary, secondary);
  }

  protected patchThesis(partial: Partial<ThesisDraft>): void {
    this.thesisDraft.set({ ...this.thesisDraft(), ...partial });
  }

  protected patchGraduate(partial: Partial<GraduateDraft>): void {
    this.graduateDraft.set({ ...this.graduateDraft(), ...partial });
  }

  protected act(action: string, thesis: UniThesis): void {
    switch (action) {
      case 'approve':
        void this.approve(thesis);
        break;
      case 'plagiarism':
        this.score.set(thesis.plagiarism_similarity_score);
        this.plagiarismTarget.set(thesis);
        break;
      case 'deposit':
        this.file.set(null);
        this.depositTarget.set(thesis);
        break;
      case 'schedule':
        this.sessionDate.set('');
        this.scheduleTarget.set(thesis);
        break;
      case 'graduate':
        this.graduateDraft.set(newGraduateDraft(thesis.graduation_session_date));
        this.modalFeedback.set(null);
        this.graduateTarget.set(thesis);
        break;
    }
  }

  protected async requestThesis(): Promise<void> {
    const careerId = this.persona.careerId();
    const payload = this.thesisPayload();
    if (careerId === null || payload === null) {
      return;
    }
    const outcome = await this.store.request(careerId, payload);
    this.feedback.set(feedbackOf(outcome, 'UNI.MSG.thesis_requested'));
    if (outcome.ok) {
      this.thesisOpen.set(false);
      this.thesisDraft.set({ thesis_title: '', co_supervisor_name: '' });
    }
  }

  private async approve(thesis: UniThesis): Promise<void> {
    this.feedback.set(
      feedbackOf(
        await this.store.approve(this.persona.careerId(), thesis.id),
        'UNI.MSG.thesis_approved',
      ),
    );
  }

  protected async recordPlagiarism(): Promise<void> {
    const thesis = this.plagiarismTarget();
    const score = this.score();
    if (thesis === null || score === null) {
      return;
    }
    this.feedback.set(
      feedbackOf(
        await this.store.plagiarism(this.persona.careerId(), thesis.id, Number(score)),
        'UNI.MSG.plagiarism_recorded',
      ),
    );
    this.plagiarismTarget.set(null);
  }

  protected pickFile(event: Event): void {
    const picked = (event.target as HTMLInputElement).files?.item(0) ?? null;
    this.file.set(picked !== null && isPdfFile(picked) ? picked : null);
  }

  protected async deposit(): Promise<void> {
    const thesis = this.depositTarget();
    const file = this.file();
    if (thesis === null || file === null) {
      return;
    }
    this.feedback.set(
      feedbackOf(
        await this.store.deposit(this.persona.careerId(), thesis.id, file),
        'UNI.MSG.thesis_deposited',
      ),
    );
    this.depositTarget.set(null);
  }

  protected async schedule(): Promise<void> {
    const thesis = this.scheduleTarget();
    if (thesis === null || this.sessionDate() === '') {
      return;
    }
    this.feedback.set(
      feedbackOf(
        await this.store.schedule(this.persona.careerId(), thesis.id, this.sessionDate()),
        'UNI.MSG.graduation_scheduled',
      ),
    );
    this.scheduleTarget.set(null);
  }

  protected async graduate(): Promise<void> {
    const thesis = this.graduateTarget();
    const payload = this.graduatePayload();
    if (thesis === null || payload === null) {
      return;
    }
    const outcome = await this.store.graduate(this.persona.careerId(), thesis.id, payload);
    this.modalFeedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
    if (outcome.ok) {
      this.supplementThesisId.set(thesis.id);
      this.graduateTarget.set(null);
      this.feedback.set(feedbackOf(outcome, 'UNI.MSG.degree_issued'));
    }
  }

  protected async openSupplement(thesis: UniThesis): Promise<void> {
    this.supplementThesisId.set(thesis.id);
    const outcome = await this.store.loadSupplement(thesis.id);
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected async downloadHtml(): Promise<void> {
    const id = this.supplementThesisId();
    if (id !== null) {
      this.feedback.set(
        feedbackOf(
          await this.store.downloadSupplementHtml(id),
          'UNI.UI.graduation.supplementDownloaded',
        ),
      );
    }
  }

  protected async downloadBadge(thesis: UniThesis): Promise<void> {
    this.feedback.set(
      feedbackOf(
        await this.store.downloadOpenBadge(thesis.id),
        'UNI.UI.graduation.badgeDownloaded',
      ),
    );
  }

  protected async downloadBadgeOfSupplement(): Promise<void> {
    const id = this.supplementThesisId();
    if (id !== null) {
      this.feedback.set(
        feedbackOf(await this.store.downloadOpenBadge(id), 'UNI.UI.graduation.badgeDownloaded'),
      );
    }
  }
}

export function newGraduateDraft(date: string | null = null): GraduateDraft {
  return {
    graduation_date: date ?? '',
    commission_bonus_points: null,
    commission_laude: false,
    primary_language: 'it',
    virtual_stamp_duty_auth: '',
    thesis_grade: null,
  };
}
