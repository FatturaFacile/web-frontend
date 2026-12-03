import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { VoiceAssistantApiService } from '../data-access/voice-assistant-api.service';
import { VoiceIntentCategory, VoiceIntentName, VoiceLinking } from '../models/voice-assistant.models';
import { apiErrorText, VOICE_CATEGORY_ORDER, VOICE_INTENT_CATEGORIES } from '../voice-assistant.util';

/** Intents that always sit behind the Voice PIN, whatever the device. */
const PIN_ALWAYS: readonly VoiceIntentName[] = ['executive_morning_briefing', 'check_cash_liquidity', 'check_monthly_revenue', 'check_overdue_invoices'];

/** The permission matrix of a linking: one switch per intent, grouped in Executive Finance, Time and Attendance, CRM and Service, Warehouse Pick-by-Voice. */
@Component({
  selector: 'app-voice-permissions-drawer',
  imports: [FormsModule, TranslatePipe, NzButtonModule, NzDrawerModule, NzSwitchModule, NzTagModule],
  template: `
    <nz-drawer [nzVisible]="linking() !== null" [nzTitle]="'VOICE.PERMISSIONS.TITLE' | translate" nzWidth="480" (nzOnClose)="closed.emit()">
      <ng-container *nzDrawerContent>
        <p class="hint">{{ 'VOICE.PERMISSIONS.HINT' | translate }}</p>
        @for (category of categories; track category) {
          <section class="category" [attr.data-testid]="'category-' + category">
            <header>
              <h4>{{ 'VOICE.PERMISSIONS.CATEGORY_' + category.toUpperCase() | translate }}</h4>
              <nz-switch [ngModel]="categoryEnabled(category)" (ngModelChange)="toggleCategory(category, $event)" [attr.data-testid]="'category-switch-' + category"></nz-switch>
            </header>
            @for (intent of intentsOf(category); track intent) {
              <div class="row">
                <span>
                  {{ 'VOICE.INTENT.' + intent.toUpperCase() | translate }}
                  @if (needsPin(intent)) {
                    <nz-tag nzColor="orange">{{ 'VOICE.PERMISSIONS.PIN_BADGE' | translate }}</nz-tag>
                  }
                </span>
                <nz-switch [ngModel]="allowed().has(intent)" (ngModelChange)="toggle(intent, $event)" [attr.data-testid]="'intent-switch-' + intent"></nz-switch>
              </div>
            }
          </section>
        }
        <div class="footer">
          <button nz-button type="button" (click)="closed.emit()">{{ 'VOICE.PERMISSIONS.CANCEL' | translate }}</button>
          <button nz-button nzType="primary" type="button" [nzLoading]="saving()" (click)="save()" data-testid="permissions-save">{{ 'VOICE.PERMISSIONS.SAVE' | translate }}</button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .hint {
      color: rgba(0, 0, 0, 0.55);
    }
    .category {
      margin-bottom: 20px;
    }
    .category header,
    .row {
      align-items: center;
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
    }
    .category h4 {
      margin: 0;
    }
    .footer {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
    }
  `,
})
export class VoicePermissionsDrawerComponent {
  private readonly api = inject(VoiceAssistantApiService);
  private readonly toast = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  readonly linking = input<VoiceLinking | null>(null);
  readonly closed = output<void>();
  readonly saved = output<VoiceLinking>();

  protected readonly categories = VOICE_CATEGORY_ORDER;
  protected readonly allowed = signal<ReadonlySet<VoiceIntentName>>(new Set());
  protected readonly saving = signal(false);

  constructor() {
    effect(() => {
      this.allowed.set(new Set(this.linking()?.allowed_voice_intents ?? []));
    });
  }

  protected intentsOf(category: VoiceIntentCategory): readonly VoiceIntentName[] {
    return VOICE_INTENT_CATEGORIES[category];
  }

  protected needsPin(intent: VoiceIntentName): boolean {
    return PIN_ALWAYS.includes(intent);
  }

  protected categoryEnabled(category: VoiceIntentCategory): boolean {
    return this.intentsOf(category).every((intent) => this.allowed().has(intent));
  }

  protected toggle(intent: VoiceIntentName, enabled: boolean): void {
    const next = new Set(this.allowed());
    if (enabled) {
      next.add(intent);
    } else {
      next.delete(intent);
    }
    this.allowed.set(next);
  }

  protected toggleCategory(category: VoiceIntentCategory, enabled: boolean): void {
    const next = new Set(this.allowed());
    for (const intent of this.intentsOf(category)) {
      if (enabled) {
        next.add(intent);
      } else {
        next.delete(intent);
      }
    }
    this.allowed.set(next);
  }

  protected save(): void {
    const current = this.linking();
    if (current === null) {
      return;
    }
    this.saving.set(true);
    this.api.updateLinking(current.id, { allowed_voice_intents: [...this.allowed()] }).subscribe({
      next: (response) => {
        this.saving.set(false);
        this.toast.success(this.i18n.translate('VOICE.PERMISSIONS.SAVED'));
        this.saved.emit(response.data);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toast.error(apiErrorText(error, this.i18n.translate('VOICE.PERMISSIONS.SAVE_ERROR')));
      },
    });
  }
}
