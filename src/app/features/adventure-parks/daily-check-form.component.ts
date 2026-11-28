import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AP_DAILY_CHECK_ITEM_KEYS, ApDailyCheckItem } from '@core';
import { SignaturePadComponent, TranslatePipe } from '@shared';
import { todayParam } from './adventure-parks.util';
import { PpeStore } from './ppe.store';

/**
 * The daily pre-opening check of the course: the operator confirms each item of the checklist (cables, platforms, anchor
 * points, braking systems, ...), notes what is wrong and signs. A day with one failed item is recorded as FAIL. Once the check of
 * the day exists the form gives way to its summary.
 */
@Component({
  selector: 'app-ap-daily-check-form',
  imports: [
    FormsModule,
    SignaturePadComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzSwitchModule,
    NzTagModule,
  ],
  template: `
    @if (store.dailyCheck(); as done) {
      <section data-test="daily-check-summary">
        <nz-alert
          nzShowIcon
          [nzType]="done.outcome === 'PASS' ? 'success' : 'error'"
          [nzMessage]="
            'adventureParks.dailyCheck.recorded' | translate: { name: done.checked_by_name }
          "
          [nzDescription]="'adventureParks.inspectionOutcome.' + done.outcome | translate"
        ></nz-alert>
        <ul class="items">
          @for (item of done.items; track item.key) {
            <li>
              <nz-tag [nzColor]="item.ok ? 'green' : 'red'">{{
                (item.ok ? 'adventureParks.dailyCheck.ok' : 'adventureParks.dailyCheck.ko')
                  | translate
              }}</nz-tag>
              {{ 'adventure_parks.daily_check.' + item.key | translate }}
              @if (item.notes) {
                <span class="muted">{{ item.notes }}</span>
              }
            </li>
          }
        </ul>
      </section>
    } @else {
      <form data-test="daily-check-form" (submit)="submit($event)">
        <p class="muted">{{ 'adventureParks.dailyCheck.hint' | translate }}</p>
        <ul class="items">
          @for (item of items(); track item.key) {
            <li [attr.data-test]="'item-' + item.key">
              <nz-switch
                [nzId]="'ap-daily-' + item.key"
                [ngModel]="item.ok"
                [name]="'ok-' + item.key"
                (ngModelChange)="setOk(item.key, $event)"
              ></nz-switch>
              <label [for]="'ap-daily-' + item.key">{{
                'adventure_parks.daily_check.' + item.key | translate
              }}</label>
              @if (!item.ok) {
                <input
                  nz-input
                  class="note"
                  [name]="'note-' + item.key"
                  [attr.aria-label]="'adventureParks.field.notes' | translate"
                  [placeholder]="'adventureParks.field.notes' | translate"
                  [ngModel]="item.notes ?? ''"
                  (ngModelChange)="setNote(item.key, $event)"
                />
              }
            </li>
          }
        </ul>
        <label class="field" for="ap-daily-name">
          <span>{{ 'adventureParks.field.checkedBy' | translate }}</span>
          <input id="ap-daily-name" nz-input name="checked_by" [(ngModel)]="checkedBy" />
        </label>
        <label class="field" for="ap-daily-notes">
          <span>{{ 'adventureParks.field.notes' | translate }}</span>
          <textarea
            id="ap-daily-notes"
            nz-input
            rows="2"
            name="notes"
            [(ngModel)]="notes"
          ></textarea>
        </label>
        <app-signature-pad (signatureChange)="signature.set($event)"></app-signature-pad>
        @if (error(); as key) {
          <nz-alert
            nzType="error"
            nzShowIcon
            data-test="daily-check-error"
            [nzMessage]="key | translate"
          ></nz-alert>
        }
        <button
          nz-button
          nzType="primary"
          type="submit"
          data-test="daily-check-submit"
          [disabled]="!canSubmit()"
          [nzLoading]="saving()"
        >
          {{ 'adventureParks.dailyCheck.submit' | translate }}
        </button>
      </form>
    }
  `,
  styles: `
    .items {
      list-style: none;
      margin: 0 0 12px;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .items li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .note {
      max-width: 280px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
      max-width: 420px;
    }
    .muted {
      color: var(--ant-text-color-secondary, #595959);
    }
  `,
})
export class DailyCheckFormComponent implements OnInit {
  protected readonly store = inject(PpeStore);

  protected checkedBy = '';
  protected notes = '';
  protected readonly signature = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<ApDailyCheckItem[]>([]);

  protected canSubmit(): boolean {
    return (
      this.signature() !== null &&
      !this.saving() &&
      this.items().length > 0 &&
      this.checkedBy.trim() !== ''
    );
  }

  ngOnInit(): void {
    const keys = this.store.lookups()?.daily_check_items.map((item) => item.key) ?? [
      ...AP_DAILY_CHECK_ITEM_KEYS,
    ];
    this.items.set(keys.map((key) => ({ key, ok: true, notes: null })));
  }

  protected setOk(key: string, ok: boolean): void {
    this.items.update((list) => list.map((item) => (item.key === key ? { ...item, ok } : item)));
  }

  protected setNote(key: string, notes: string): void {
    this.items.update((list) => list.map((item) => (item.key === key ? { ...item, notes } : item)));
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const signature = this.signature();
    if (signature === null) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const outcome = await this.store.saveDailyCheck({
      check_date: todayParam(),
      checked_by_name: this.checkedBy.trim(),
      items: this.items().map((item) => ({
        key: item.key,
        ok: item.ok,
        notes: item.ok || !item.notes ? null : item.notes,
      })),
      signature,
      notes: this.notes.trim() === '' ? null : this.notes.trim(),
    });
    this.saving.set(false);
    if (!outcome.ok) {
      this.error.set(outcome.errorKey);
    }
  }
}
