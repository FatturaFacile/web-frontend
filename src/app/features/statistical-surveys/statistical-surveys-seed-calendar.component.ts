import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import {
  SVY_AUTHORITIES,
  SvyAuthority,
  SvySeedCalendarPayload,
  SvySeedCalendarResult,
} from '@core';
import { TranslatePipe } from '@shared';
import { authorityFlag, SvyFeedback } from './statistical-surveys.util';

export interface SeedCalendarDraft {
  year: number | null;
  authorities: SvyAuthority[];
}

export function draftOfSeedCalendar(now: Date = new Date()): SeedCalendarDraft {
  return { year: now.getFullYear() + 1, authorities: [...SVY_AUTHORITIES] };
}

/** The payload of the draft, null while the year is invalid or no authority is picked. */
export function payloadOfSeedCalendar(draft: SeedCalendarDraft): SvySeedCalendarPayload | null {
  const year = draft.year;
  if (year === null || !Number.isInteger(year) || year < 2000 || year > 2100) {
    return null;
  }
  return draft.authorities.length === 0 ? null : { year, authorities: draft.authorities };
}

/** Generates the annual calendar of obligations of the authorities (modal) and shows how many were created or already existed. */
@Component({
  selector: 'app-svy-seed-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    TranslatePipe,
  ],
  styleUrl: './statistical-surveys.scss',
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'STATSURVEY.UI.seed.title' | translate"
      [nzFooter]="footer"
      nzWidth="520px"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'STATSURVEY.UI.seed.intro' | translate }}</p>
        @if (error(); as f) {
          <nz-alert
            class="feedback"
            data-test="seed-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        @if (result(); as r) {
          <nz-alert
            class="feedback"
            data-test="seed-result"
            nzType="success"
            nzShowIcon
            [nzMessage]="
              'STATSURVEY.UI.seed.result'
                | translate: { created: r.created.length, skipped: r.skipped }
            "
          ></nz-alert>
        }
        <div class="stack">
          <label class="field" for="ss-seed-year">
            <span>{{ 'STATSURVEY.UI.field.referenceYear' | translate }}</span>
            <input
              nz-input
              id="ss-seed-year"
              type="number"
              min="2000"
              max="2100"
              [ngModel]="draft().year"
              (ngModelChange)="draft.set({ year: $event, authorities: draft().authorities })"
            />
          </label>
          <fieldset class="stack">
            <legend>{{ 'STATSURVEY.UI.seed.authorities' | translate }}</legend>
            @for (authority of authorities; track authority) {
              <label>
                <input
                  type="checkbox"
                  [attr.data-test]="'seed-' + authority"
                  [checked]="draft().authorities.includes(authority)"
                  (change)="onToggle(authority, $event)"
                />
                {{ authorityFlag(authority) }}
                {{ 'STATSURVEY.V.AUTHORITY.' + authority | translate }}
              </label>
            }
          </fieldset>
        </div>
      </ng-container>
    </nz-modal>

    <ng-template #footer>
      <button nz-button data-test="seed-close" (click)="closed.emit()">
        {{ 'STATSURVEY.UI.action.close' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="seed-generate"
        [disabled]="!valid()"
        [nzLoading]="saving()"
        (click)="submit()"
      >
        {{ 'STATSURVEY.UI.seed.generate' | translate }}
      </button>
    </ng-template>
  `,
})
export class SvySeedCalendarComponent {
  readonly open = input.required<boolean>();
  readonly saving = input(false);
  readonly error = input<SvyFeedback | null>(null);
  readonly result = input<SvySeedCalendarResult | null>(null);
  readonly generate = output<SvySeedCalendarPayload>();
  readonly closed = output<void>();

  protected readonly authorities = SVY_AUTHORITIES;
  protected readonly draft = linkedSignal<boolean, SeedCalendarDraft>({
    source: () => this.open(),
    computation: () => draftOfSeedCalendar(),
  });
  protected readonly valid = computed(() => payloadOfSeedCalendar(this.draft()) !== null);

  protected readonly authorityFlag = authorityFlag;

  protected onToggle(authority: SvyAuthority, event: Event): void {
    this.toggle(authority, (event.target as HTMLInputElement).checked);
  }

  protected toggle(authority: SvyAuthority, checked: boolean): void {
    const current = this.draft();
    const authorities = checked
      ? [...current.authorities.filter((item) => item !== authority), authority]
      : current.authorities.filter((item) => item !== authority);
    this.draft.set({ ...current, authorities });
  }

  protected submit(): void {
    const payload = payloadOfSeedCalendar(this.draft());
    if (payload !== null) {
      this.generate.emit(payload);
    }
  }
}
