import { DatePipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  AuthStore,
  CertifiedMailDeadline,
  CertifiedMailEntityOption,
  CertifiedMailEntityType,
  CertifiedMailMessageDetail,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { CertifiedMailStore } from './certified-mail.store';
import { CM_ENTITY_TYPES, countdownKey, urgencyColor } from './certified-mail.util';

/** NLP extraction tab: classified act, extracted facts, the deadlines with their calculation, acknowledgment and ERP linking. */
@Component({
  selector: 'app-cm-nlp-tab',
  imports: [
    DatePipe,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzTagModule,
  ],
  styleUrl: './certified-mail.scss',
  template: `
    <section class="cmx-section" data-testid="cmx-nlp-extraction">
      <h4>{{ 'certifiedMail.nlp.extraction' | translate }}</h4>
      <dl class="cmx-facts">
        <dt>{{ 'certifiedMail.nlp.category' | translate }}</dt>
        <dd>
          {{ 'certifiedMail.actCategory.' + detail().act_category | translate }}
          @if (detail().confidence !== null) {
            <span>({{ 'certifiedMail.nlp.confidence' | translate }}: {{ confidence() }}%)</span>
          }
        </dd>
        @if (detail().language) {
          <dt>{{ 'certifiedMail.nlp.language' | translate }}</dt>
          <dd>{{ 'certifiedMail.language.' + detail().language | translate }}</dd>
        }
        <dt>{{ 'certifiedMail.nlp.authority' | translate }}</dt>
        <dd>{{ detail().issuing_authority ?? '-' }}</dd>
        <dt>{{ 'certifiedMail.nlp.taxId' | translate }}</dt>
        <dd>{{ detail().tax_id ?? '-' }}</dd>
        <dt>{{ 'certifiedMail.nlp.caseReference' | translate }}</dt>
        <dd>{{ detail().case_reference ?? '-' }}</dd>
        <dt>{{ 'certifiedMail.nlp.amount' | translate }}</dt>
        <dd>{{ detail().amount ? detail().currency + ' ' + detail().amount : '-' }}</dd>
        <dt>{{ 'certifiedMail.nlp.summary' | translate }}</dt>
        <dd>{{ detail().summary ?? '-' }}</dd>
      </dl>
    </section>

    <section class="cmx-section" data-testid="cmx-nlp-handling">
      <h4>{{ 'certifiedMail.nlp.handling' | translate }}</h4>
      <dl class="cmx-facts">
        <dt>{{ 'certifiedMail.nlp.assignee' | translate }}</dt>
        <dd>{{ detail().assigned_user?.name ?? detail().assigned_role ?? '-' }}</dd>
        <dt>{{ 'certifiedMail.nlp.takenChargeAt' | translate }}</dt>
        <dd>{{ detail().taken_charge_at | date: 'dd/MM/yyyy HH:mm' }}</dd>
        <dt>{{ 'certifiedMail.nlp.acknowledgedAt' | translate }}</dt>
        <dd>{{ detail().acknowledged_at | date: 'dd/MM/yyyy HH:mm' }}</dd>
      </dl>
      @if (canWrite()) {
        <div class="cmx-actions">
          @if (!detail().acknowledged_at) {
            <button
              nz-button
              nzType="primary"
              [nzLoading]="store.saving()"
              data-testid="cmx-acknowledge"
              (click)="acknowledge()"
            >
              {{ 'certifiedMail.nlp.acknowledge' | translate }}
            </button>
          }
          <button
            nz-button
            [nzLoading]="store.saving()"
            data-testid="cmx-assign-me"
            (click)="assignToMe()"
          >
            {{ 'certifiedMail.nlp.assignToMe' | translate }}
          </button>
        </div>
      }
    </section>

    <section class="cmx-section" data-testid="cmx-nlp-link">
      <h4>{{ 'certifiedMail.nlp.link' | translate }}</h4>
      @if (detail().linked_entity; as entity) {
        <p data-testid="cmx-linked">
          <nz-tag nzColor="blue">{{
            'certifiedMail.entityType.' + entity.type | translate
          }}</nz-tag>
          {{ entity.label }}
          @if (canWrite()) {
            <button nz-button nzSize="small" data-testid="cmx-unlink" (click)="unlink()">
              {{ 'certifiedMail.nlp.unlink' | translate }}
            </button>
          }
        </p>
      } @else {
        <p>{{ 'certifiedMail.nlp.notLinked' | translate }}</p>
      }
      @if (canWrite()) {
        <div class="cmx-link-row">
          <nz-select
            style="min-width: 160px"
            [ngModel]="entityType()"
            (ngModelChange)="onTypeChange($event)"
            [attr.aria-label]="'certifiedMail.nlp.entityType' | translate"
            data-testid="cmx-link-type"
          >
            @for (type of entityTypes; track type) {
              <nz-option
                [nzValue]="type"
                [nzLabel]="'certifiedMail.entityType.' + type | translate"
              />
            }
          </nz-select>
          <nz-select
            style="min-width: 260px"
            nzShowSearch
            nzServerSearch
            [nzPlaceHolder]="'certifiedMail.nlp.searchEntity' | translate"
            [ngModel]="selectedEntity()"
            (ngModelChange)="selectedEntity.set($event)"
            (nzOnSearch)="search($event)"
            data-testid="cmx-link-entity"
          >
            @for (option of options(); track option.id) {
              <nz-option [nzValue]="option.id" [nzLabel]="option.label" />
            }
          </nz-select>
          <button
            nz-button
            [disabled]="selectedEntity() === null"
            [nzLoading]="store.saving()"
            data-testid="cmx-link-save"
            (click)="link()"
          >
            {{ 'certifiedMail.nlp.linkSave' | translate }}
          </button>
        </div>
      }
    </section>

    <section class="cmx-section" data-testid="cmx-nlp-deadlines">
      <h4>{{ 'certifiedMail.nlp.deadlines' | translate }}</h4>
      @for (deadline of detail().deadlines; track deadline.id) {
        <article class="cmx-deadline" [attr.data-testid]="'cmx-deadline-' + deadline.id">
          <p class="cmx-clause">{{ deadline.clause_excerpt }}</p>
          <p>
            <nz-tag [nzColor]="color(deadline)">{{
              'certifiedMail.urgency.' + deadline.urgency_level | translate
            }}</nz-tag>
            <strong>{{ deadline.due_at | date: 'dd/MM/yyyy' }}</strong>
            ({{ countdown(deadline) }})
          </p>
          <dl class="cmx-facts">
            <dt>{{ 'certifiedMail.deadline.rule' | translate }}</dt>
            <dd>{{ deadline.rule_code }}</dd>
            <dt>{{ 'certifiedMail.deadline.start' | translate }}</dt>
            <dd>{{ deadline.start_date | date: 'dd/MM/yyyy' }}</dd>
            <dt>{{ 'certifiedMail.deadline.offset' | translate }}</dt>
            <dd>
              @if (deadline.is_immediate) {
                {{ 'certifiedMail.deadline.immediate' | translate }}
              } @else {
                {{ deadline.offset_value }}
                {{
                  deadline.offset_unit
                    ? ('certifiedMail.deadline.unit.' + deadline.offset_unit | translate)
                    : ''
                }}
              }
            </dd>
            @if (deadline.calendar_adjusted) {
              <dt>{{ 'certifiedMail.deadline.calendar' | translate }}</dt>
              <dd>
                {{ 'certifiedMail.deadline.adjusted' | translate }}
                @if (deadline.calendar_jurisdiction) {
                  ({{ 'certifiedMail.jurisdiction.' + deadline.calendar_jurisdiction | translate }})
                }
              </dd>
            }
            @if (deadline.escalation_level > 0) {
              <dt>{{ 'certifiedMail.deadline.escalation' | translate }}</dt>
              <dd>
                {{ deadline.escalation_level }} -
                {{ deadline.escalated_at | date: 'dd/MM/yyyy HH:mm' }}
              </dd>
            }
          </dl>
          @if (deadline.resolved_at) {
            <nz-tag nzColor="green">{{ 'certifiedMail.deadline.resolved' | translate }}</nz-tag>
            {{ deadline.resolution_note }}
          } @else if (canWrite()) {
            <div class="cmx-link-row">
              <input
                nz-input
                style="max-width: 320px"
                [attr.aria-label]="'certifiedMail.deadline.note' | translate"
                [placeholder]="'certifiedMail.deadline.note' | translate"
                [ngModel]="notes()[deadline.id] ?? ''"
                (ngModelChange)="setNote(deadline.id, $event)"
              />
              <button
                nz-button
                [nzLoading]="store.saving()"
                [attr.data-testid]="'cmx-resolve-' + deadline.id"
                (click)="resolve(deadline)"
              >
                {{ 'certifiedMail.deadline.resolve' | translate }}
              </button>
            </div>
          }
        </article>
      } @empty {
        <p>{{ 'certifiedMail.nlp.noDeadlines' | translate }}</p>
      }
    </section>
  `,
})
export class CmNlpTabComponent {
  readonly detail = input.required<CertifiedMailMessageDetail>();
  readonly canWrite = input(false);

  protected readonly store = inject(CertifiedMailStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  private readonly auth = inject(AuthStore);

  protected readonly entityTypes = CM_ENTITY_TYPES;
  protected readonly entityType = signal<CertifiedMailEntityType>('customer');
  protected readonly options = signal<CertifiedMailEntityOption[]>([]);
  protected readonly selectedEntity = signal<string | null>(null);
  protected readonly notes = signal<Record<string, string>>({});

  private searchTicket = 0;

  protected confidence(): string {
    const value = Number(this.detail().confidence ?? 0);

    return String(Math.round(value <= 1 ? value * 100 : value));
  }

  protected color(deadline: CertifiedMailDeadline): string {
    return urgencyColor(deadline.urgency_level);
  }

  protected countdown(deadline: CertifiedMailDeadline): string {
    const { key, params } = countdownKey(deadline.days_remaining);

    return this.i18n.translate(key, params);
  }

  protected setNote(id: string, value: string): void {
    this.notes.update((notes) => ({ ...notes, [id]: value }));
  }

  protected onTypeChange(type: CertifiedMailEntityType): void {
    this.entityType.set(type);
    this.selectedEntity.set(null);
    this.options.set([]);
  }

  protected async search(q: string): Promise<void> {
    const ticket = ++this.searchTicket;
    const found = await this.store.lookup(this.entityType(), q);
    if (ticket === this.searchTicket) {
      this.options.set(found);
    }
  }

  protected async acknowledge(): Promise<void> {
    await this.report(this.store.acknowledge(this.detail().id), 'certifiedMail.nlp.acknowledged');
  }

  protected async assignToMe(): Promise<void> {
    const user = this.auth.user();
    if (user === null) {
      return;
    }
    await this.report(
      this.store.assign(this.detail().id, { user_id: user.id }),
      'certifiedMail.nlp.assigned',
    );
  }

  protected async link(): Promise<void> {
    const id = this.selectedEntity();
    if (id === null) {
      return;
    }
    await this.report(
      this.store.linkEntity(this.detail().id, this.entityType(), id),
      'certifiedMail.nlp.linked',
    );
    this.selectedEntity.set(null);
  }

  protected async unlink(): Promise<void> {
    const entity = this.detail().linked_entity;
    if (entity === null) {
      return;
    }
    await this.report(
      this.store.linkEntity(this.detail().id, entity.type, null),
      'certifiedMail.nlp.unlinked',
    );
  }

  protected async resolve(deadline: CertifiedMailDeadline): Promise<void> {
    await this.report(
      this.store.resolveDeadline(deadline.id, this.notes()[deadline.id]),
      'certifiedMail.deadline.resolvedMessage',
    );
  }

  private async report(
    pending: Promise<{ ok: boolean; error: string | null }>,
    successKey: string,
  ): Promise<void> {
    const outcome = await pending;
    if (outcome.ok) {
      this.message.success(this.i18n.translate(successKey));
    } else {
      this.message.error(this.i18n.translate(outcome.error ?? 'certifiedMail.error.generic'));
    }
  }
}
