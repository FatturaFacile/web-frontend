import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { WpScanStep } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ShortPickModalComponent, WpShortConfirmation } from './short-pick-modal.component';
import { PickExecutionStore } from './wms-picking.stores';
import { closedLineCount, locationAddress, requiredSteps, trimQuantity } from './wms-picking.util';
import { WpTagComponent } from './wp-tag.component';

/**
 * Guided pick execution for a handheld or a cart tablet: one stop at a time, scan the bin, the item and the cart
 * compartment, confirm. The input keeps the focus so a barcode scanner (a keyboard wedge) can be used without touching
 * the screen; a wrong scan is shown in large text and sounded.
 */
@Component({
  selector: 'app-pick-execution',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzProgressModule,
    NzSpinModule,
    PageHeaderComponent,
    RouterLink,
    ShortPickModalComponent,
    TranslatePipe,
    WpTagComponent,
  ],
  providers: [PickExecutionStore],
  styleUrl: './wms-picking.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.WMS_PICKING_EXECUTE' | translate"
      [subtitle]="'WMSPICK.UI.exec.subtitle' | translate"
    ></app-page-header>

    @if (store.feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="exec-feedback"
        role="alert"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.task(); as task) {
        <nz-progress
          [nzPercent]="percent()"
          [attr.aria-label]="'WMSPICK.UI.column.progress' | translate"
        ></nz-progress>
        <p class="hint">{{ done() }} / {{ task.lines?.length ?? 0 }}</p>

        @if (store.finished()) {
          <div class="exec-card done" data-test="exec-finished">
            <h2>{{ 'WMSPICK.UI.exec.finished' | translate }}</h2>
            <a
              nz-button
              nzType="primary"
              [routerLink]="['/wms/picking/waves', task.picking_wave_id]"
              >{{ 'WMSPICK.UI.exec.backToWave' | translate }}</a
            >
          </div>
        } @else if (store.current(); as line) {
          <div class="exec-card" data-test="exec-step">
            <div class="exec-where">
              <span class="exec-label">{{ 'WMSPICK.UI.exec.goTo' | translate }}</span>
              <span class="exec-address mono">{{ line.bin?.code }}</span>
              <span class="hint"
                >{{ address() }} · {{ 'WMSPICK.UI.column.zone' | translate }}
                {{ line.location?.zone_code }}</span
              >
            </div>

            <div class="exec-what">
              <strong>{{ line.item?.sku }}</strong>
              <span>{{ line.item?.name }}</span>
              <span class="exec-qty">{{ trim(line.quantity_requested) }}</span>
              @if (line.target_slot; as slot) {
                <span class="exec-slot mono"
                  >{{ 'WMSPICK.UI.exec.toSlot' | translate }} {{ slot.slot_code }}</span
                >
              }
              @if (line.status === 'skipped') {
                <app-wp-tag [value]="line.status" color="orange" icon="fa-solid fa-forward" />
              }
            </div>

            <ol class="exec-steps" data-test="exec-steps">
              @for (step of steps(); track step) {
                <li
                  [class.current]="step === store.step()"
                  [class.confirmed]="store.confirmed().includes(step)"
                >
                  <i
                    [class]="
                      store.confirmed().includes(step)
                        ? 'fa-solid fa-circle-check'
                        : 'fa-regular fa-circle'
                    "
                    aria-hidden="true"
                  ></i>
                  {{ 'WMSPICK.UI.exec.step.' + step | translate }}
                </li>
              }
            </ol>

            <label class="exec-scan" for="exec-scan-input">
              <span>{{ 'WMSPICK.UI.exec.scanPrompt.' + store.step() | translate }}</span>
              <input
                #scanInput
                id="exec-scan-input"
                class="exec-input mono"
                type="text"
                autocomplete="off"
                inputmode="none"
                data-test="exec-scan-input"
                [disabled]="store.busy()"
                [(ngModel)]="code"
                (keydown.enter)="submit()"
              />
            </label>

            <div class="exec-actions">
              <button
                nz-button
                nzSize="large"
                nzType="primary"
                data-test="exec-confirm"
                [disabled]="!ready() || store.busy()"
                [nzLoading]="store.busy()"
                (click)="confirm()"
              >
                {{ 'WMSPICK.UI.exec.confirm' | translate }}
              </button>
              <button
                nz-button
                nzSize="large"
                data-test="exec-skip"
                [disabled]="store.busy()"
                (click)="skip()"
              >
                {{ 'WMSPICK.UI.exec.skip' | translate }}
              </button>
              <button
                nz-button
                nzSize="large"
                nzDanger
                data-test="exec-short"
                [disabled]="store.busy()"
                (click)="openShort()"
              >
                {{ 'WMSPICK.UI.exec.short' | translate }}
              </button>
            </div>
          </div>
        }

        @if (store.reconciliation(); as reconciliation) {
          <nz-alert
            class="feedback"
            data-test="exec-reconciliation"
            nzType="info"
            nzShowIcon
            [nzMessage]="
              'WMSPICK.UI.exec.reconciled'
                | translate
                  : {
                      reference: reconciliation.reference ?? '-',
                      adjusted: trim(reconciliation.adjusted),
                    }
            "
          ></nz-alert>
        }
      }
    </nz-spin>

    <app-short-pick-modal
      [visible]="shortOpen()"
      [line]="store.current()"
      [preview]="store.shortPreview()"
      [busy]="store.busy()"
      (closed)="closeShort()"
      (previewed)="store.previewShort($event)"
      (confirmed)="confirmShort($event)"
    />
  `,
  styles: [
    `
      .exec-card {
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 20px;
        border: 1px solid var(--ff-color-border, var(--ant-color-border));
        border-radius: 12px;
      }
      .exec-address {
        font-size: 40px;
        font-weight: 700;
        line-height: 1.1;
      }
      .exec-where,
      .exec-what {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .exec-label {
        text-transform: uppercase;
        font-size: 12px;
        letter-spacing: 0.06em;
      }
      .exec-qty {
        font-size: 32px;
        font-weight: 700;
      }
      .exec-steps {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .exec-steps li.current {
        font-weight: 700;
      }
      .exec-steps li.confirmed {
        color: var(--ff-color-success, var(--ant-color-success));
      }
      .exec-scan {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .exec-input {
        min-height: 56px;
        padding: 8px 12px;
        font-size: 24px;
        border: 2px solid var(--ff-color-primary, var(--ant-color-primary));
        border-radius: 8px;
      }
      .exec-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
      }
      .exec-actions button {
        min-height: 48px;
        min-width: 140px;
      }
    `,
  ],
})
export class PickExecutionComponent {
  /** Route parameter `:taskId`. */
  readonly taskId = input.required<string>();

  protected readonly store = inject(PickExecutionStore);
  protected readonly shortOpen = signal(false);
  protected code = '';

  private readonly scanInput = viewChild<ElementRef<HTMLInputElement>>('scanInput');

  protected readonly steps = computed((): WpScanStep[] => {
    const line = this.store.current();
    return line ? requiredSteps(line) : [];
  });
  protected readonly done = computed(() => closedLineCount(this.store.task()));
  protected readonly percent = computed(() => {
    const total = this.store.task()?.lines?.length ?? 0;
    return total === 0 ? 0 : Math.round((this.done() / total) * 100);
  });
  protected readonly address = computed(() => locationAddress(this.store.current()?.location));

  constructor() {
    effect(() => {
      void this.store.load(this.taskId());
    });

    // The scanner types into the focused input: keep the focus there after every step.
    effect(() => {
      this.store.step();
      this.store.current();
      this.store.busy();
      queueMicrotask(() => this.scanInput()?.nativeElement.focus());
    });
  }

  protected ready(): boolean {
    return this.store.scansComplete();
  }

  protected trim(value: string): string {
    return trimQuantity(value);
  }

  protected async submit(): Promise<void> {
    const barcode = this.code;
    this.code = '';
    const result = await this.store.scan(barcode);

    if (result !== null && !result.valid) {
      this.beep();
    }
  }

  protected async confirm(): Promise<void> {
    await this.store.confirm();
  }

  protected async skip(): Promise<void> {
    await this.store.skip();
  }

  protected openShort(): void {
    this.store.clearShortPreview();
    this.shortOpen.set(true);
  }

  protected closeShort(): void {
    this.shortOpen.set(false);
  }

  protected async confirmShort(confirmation: WpShortConfirmation): Promise<void> {
    if (await this.store.short(confirmation.quantity, confirmation.reason)) {
      this.shortOpen.set(false);
    }
  }

  /** A short tone for a wrong scan, where the browser allows audio. */
  private beep(): void {
    try {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      oscillator.frequency.value = 220;
      oscillator.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.25);
    } catch {
      // No audio device or autoplay blocked: the error text on screen is the feedback.
    }
  }
}
