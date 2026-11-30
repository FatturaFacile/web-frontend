import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzQRCodeModule } from 'ng-zorro-antd/qr-code';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ER_CHANNELS,
  ER_DAMAGE_TYPES,
  ER_DEVICE_TYPES,
  ER_FMI_STATUSES,
  ErChannel,
  ErChecklistResults,
  ErDamageType,
  ErDeviceType,
  ErFmiStatus,
  ErIntakePayload,
  ErTier,
} from '@core';
import { PageHeaderComponent, RadioControlDirective, TranslatePipe } from '@shared';
import { RepairIntakeStore, RepairLookupStore } from './electronics-repair.stores';
import {
  ErFeedback,
  feedbackOf,
  isChecklistComplete,
  isValidPattern,
  readImei,
  toNumber,
} from './electronics-repair.util';
import { RepairChecklistComponent } from './repair-checklist.component';
import { RepairPatternLockComponent } from './repair-pattern-lock.component';
import { RepairSignaturePadComponent } from './repair-signature-pad.component';

type CredentialMode = 'none' | 'pin' | 'pattern';
type PrintTarget = 'both' | 'esd' | 'receipt';

/**
 * The 45 second walk-in intake: the barcode scanner types the IMEI in the focused field (Luhn check on the spot, TAC model auto-fill, iCloud
 * lock warning), the customer picks the part quality tier, the unlock PIN or the 3x3 pattern (encrypted, wiped at pickup), the 20 point
 * checklist, the waivers and signs on the canvas. The result shows the ESD tray label and the receipt with the live tracking QR to print.
 */
@Component({
  selector: 'app-repair-intake',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzQRCodeModule,
    NzRadioModule,
    NzSelectModule,
    NzSwitchModule,
    NzTagModule,
    PageHeaderComponent,
    RepairChecklistComponent,
    RepairPatternLockComponent,
    RadioControlDirective,
    RepairSignaturePadComponent,
    TranslatePipe,
  ],
  providers: [RepairIntakeStore],
  styleUrl: './electronics-repair.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EREPAIR_INTAKE' | translate"
      [subtitle]="'erepair.section.intakeSubtitle' | translate"
    ></app-page-header>

    @if (feedback(); as notice) {
      <nz-alert class="feedback" data-test="feedback" [nzType]="notice.type" nzShowIcon [nzMessage]="notice.key | translate: notice.params"></nz-alert>
    }

    @if (store.result(); as result) {
      <nz-card class="er-result" data-test="intake-result" [nzTitle]="'erepair.section.resultTitle' | translate">
        <p>
          <strong data-test="result-number">{{ result.ticket.ticket_number }}</strong>
          — {{ result.labels.receipt.device }}
        </p>
        <div class="er-actions">
          <button nz-button nzType="primary" type="button" data-test="print-both" (click)="print('both')">{{ 'erepair.action.printBoth' | translate }}</button>
          <button nz-button type="button" data-test="print-esd" (click)="print('esd')">{{ 'erepair.action.printEsd' | translate }}</button>
          <button nz-button type="button" data-test="print-receipt" (click)="print('receipt')">{{ 'erepair.action.printReceipt' | translate }}</button>
          <button nz-button type="button" data-test="new-intake" (click)="restart()">{{ 'erepair.action.newIntake' | translate }}</button>
        </div>
        <div class="er-labels er-print-area">
          <div class="er-label" [class.er-no-print]="printTarget() === 'receipt'" data-test="label-esd">
            <div class="er-label-tray">{{ 'erepair.label.tray' | translate }} {{ result.labels.esd_tray.tray }}</div>
            <div>{{ result.labels.esd_tray.ticket_number }}</div>
            @for (line of result.labels.esd_tray.lines; track line) {
              <div>{{ line }}</div>
            }
            @for (flag of result.labels.esd_tray.flags; track flag) {
              <nz-tag nzColor="warning">{{ 'erepair.flag.' + flag | translate }}</nz-tag>
            }
          </div>
          <div class="er-label" [class.er-no-print]="printTarget() === 'esd'" data-test="label-receipt">
            <div class="er-label-tray">{{ result.labels.receipt.ticket_number }}</div>
            <div>{{ result.labels.receipt.customer_name }}</div>
            <div>{{ result.labels.receipt.device }}</div>
            <div>{{ result.labels.receipt.imei_or_serial }}</div>
            <div>{{ result.labels.receipt.quoted_amount }} {{ result.labels.receipt.currency }}</div>
            <nz-qrcode [nzValue]="result.labels.receipt.qr_url" [nzSize]="110"></nz-qrcode>
            <div class="hint">{{ 'erepair.label.scanToTrack' | translate }}</div>
            @if (result.labels.receipt.auto_wipe) {
              <nz-tag nzColor="green">{{ 'erepair.gdpr.autoWipe' | translate }}</nz-tag>
            }
          </div>
        </div>
      </nz-card>
    } @else {
      <nz-card [nzTitle]="'erepair.section.deviceStep' | translate">
        <div class="form-grid">
          <label class="field">
            <span>{{ 'erepair.field.imei' | translate }}</span>
            <input
              #imeiInput
              nz-input
              inputmode="numeric"
              data-test="imei"
              [placeholder]="'erepair.field.imeiPlaceholder' | translate"
              [ngModel]="imeiRaw()"
              (ngModelChange)="imeiRaw.set($event)"
            />
          </label>
          <div class="field">
            <span>{{ 'erepair.field.deviceStatus' | translate }}</span>
            <div>
              @if (imeiRaw().trim() !== '') {
                @if (reading().valid) {
                  <nz-tag nzColor="success" data-test="imei-ok">{{ (reading().isImei ? 'erepair.imei.valid' : 'erepair.imei.serial') | translate }}</nz-tag>
                } @else {
                  <nz-tag nzColor="error" data-test="imei-bad">{{ 'erepair.imei.invalid' | translate }}</nz-tag>
                }
              }
              @if (store.lookup()?.tac; as tac) {
                <nz-tag data-test="tac">TAC {{ tac }}</nz-tag>
              }
              @if (fmi() === 'ON') {
                <nz-tag nzColor="error" data-test="fmi-warning">{{ 'erepair.fmi.warning' | translate }}</nz-tag>
              }
            </div>
          </div>
          <label class="field">
            <span>{{ 'erepair.field.deviceType' | translate }}</span>
            <nz-select [ngModel]="deviceType()" (ngModelChange)="deviceType.set($event)" data-test="device-type">
              @for (type of deviceTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'erepair.deviceType.' + type | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'erepair.field.brand' | translate }}</span>
            <input nz-input data-test="brand" [ngModel]="brand()" (ngModelChange)="brand.set($event)" />
          </label>
          <label class="field">
            <span>{{ 'erepair.field.model' | translate }}</span>
            <input nz-input data-test="model" [ngModel]="model()" (ngModelChange)="model.set($event)" />
          </label>
          <label class="field">
            <span>{{ 'erepair.field.fmi' | translate }}</span>
            <nz-select [ngModel]="fmi()" (ngModelChange)="fmi.set($event)" data-test="fmi">
              @for (status of fmiStatuses; track status) {
                <nz-option [nzValue]="status" [nzLabel]="'erepair.fmi.' + status | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'erepair.field.damage' | translate }}</span>
            <nz-select [ngModel]="damage()" (ngModelChange)="setDamage($event)" data-test="damage">
              @for (type of damageTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'erepair.damage.' + type | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field wide">
            <span>{{ 'erepair.field.problem' | translate }}</span>
            <textarea nz-input rows="2" data-test="problem" [ngModel]="problem()" (ngModelChange)="problem.set($event)"></textarea>
          </label>
        </div>
      </nz-card>

      <nz-card class="er-gap" [nzTitle]="'erepair.section.qualityStep' | translate">
        @if (tiers().length === 0) {
          <p class="hint" data-test="no-tiers">{{ 'erepair.quality.none' | translate }}</p>
        }
        <div class="er-tiers">
          @for (tier of tiers(); track tier.variant_id) {
            <button
              type="button"
              class="er-tier"
              [class.selected]="tier.variant_id === selectedTier()?.variant_id"
              [disabled]="tier.stock_quantity === 0"
              [attr.data-test]="'tier-' + tier.quality_tier"
              (click)="pickTier(tier)"
            >
              <strong>{{ 'erepair.tier.' + tier.quality_tier | translate }}</strong>
              <span>{{ tier.part_name }}</span>
              <span>{{ tier.retail_price | number: '1.2-2' }} {{ currency }}</span>
              <nz-tag [nzColor]="tier.stock_quantity > 0 ? 'green' : 'red'">
                {{ 'erepair.quality.stock' | translate: { count: tier.stock_quantity, bin: tier.drawer_bin ?? '-' } }}
              </nz-tag>
            </button>
          }
        </div>
      </nz-card>

      <nz-card class="er-gap" [nzTitle]="'erepair.section.customerStep' | translate">
        <div class="form-grid">
          <label class="field">
            <span>{{ 'erepair.field.customerName' | translate }}</span>
            <input nz-input data-test="customer-name" [ngModel]="customerName()" (ngModelChange)="customerName.set($event)" />
          </label>
          <label class="field">
            <span>{{ 'erepair.field.phone' | translate }}</span>
            <input nz-input data-test="customer-phone" [ngModel]="phone()" (ngModelChange)="phone.set($event)" />
          </label>
          <label class="field">
            <span>{{ 'erepair.field.email' | translate }}</span>
            <input nz-input type="email" data-test="customer-email" [ngModel]="email()" (ngModelChange)="email.set($event)" />
          </label>
          <label class="field">
            <span>{{ 'erepair.field.channel' | translate }}</span>
            <nz-select [ngModel]="channel()" (ngModelChange)="channel.set($event)" data-test="channel">
              @for (item of channels; track item) {
                <nz-option [nzValue]="item" [nzLabel]="'erepair.channel.' + item | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'erepair.field.quoted' | translate }}</span>
            <nz-input-number class="full" [nzMin]="0" [nzStep]="5" [ngModel]="quoted()" (ngModelChange)="quoted.set($event ?? 0)" data-test="quoted"></nz-input-number>
          </label>
          <div class="field">
            <span>{{ 'erepair.field.express' | translate }}</span>
            <div>
              <nz-switch [ngModel]="express()" (ngModelChange)="express.set($event)" data-test="express"></nz-switch>
              @if (express()) {
                <nz-select class="er-inline" [ngModel]="promised()" (ngModelChange)="promised.set($event)" data-test="promised">
                  @for (minutes of promisedChoices; track minutes) {
                    <nz-option [nzValue]="minutes" [nzLabel]="'erepair.express.minutes' | translate: { count: minutes }"></nz-option>
                  }
                </nz-select>
              }
            </div>
          </div>
          <label class="field">
            <span>{{ 'erepair.field.loaner' | translate }}</span>
            <nz-select nzAllowClear [ngModel]="loanerId()" (ngModelChange)="loanerId.set($event)" data-test="loaner">
              @for (loaner of availableLoaners(); track loaner.id) {
                <nz-option [nzValue]="loaner.id" [nzLabel]="loaner.label"></nz-option>
              }
            </nz-select>
          </label>
        </div>
      </nz-card>

      <nz-card class="er-gap" [nzTitle]="'erepair.section.credentialsStep' | translate">
        <nz-alert class="feedback" nzType="info" nzShowIcon data-test="gdpr-badge" [nzMessage]="'erepair.gdpr.autoWipe' | translate" [nzDescription]="'erepair.gdpr.explain' | translate"></nz-alert>
        <nz-radio-group [ngModel]="credentialMode()" (ngModelChange)="credentialMode.set($event)" data-test="credential-mode">
          <label for="er-credential-pattern" appRadioControl nz-radio-button nzValue="pattern">{{ 'erepair.credentials.pattern' | translate }}</label>
          <label for="er-credential-pin" appRadioControl nz-radio-button nzValue="pin">{{ 'erepair.credentials.pin' | translate }}</label>
          <label for="er-credential-none" appRadioControl nz-radio-button nzValue="none">{{ 'erepair.credentials.none' | translate }}</label>
        </nz-radio-group>
        <div class="er-gap">
          @switch (credentialMode()) {
            @case ('pattern') {
              <app-repair-pattern-lock [(value)]="pattern"></app-repair-pattern-lock>
            }
            @case ('pin') {
              <input nz-input type="text" maxlength="64" data-test="passcode" autocomplete="off" [placeholder]="'erepair.field.passcode' | translate" [ngModel]="passcode()" (ngModelChange)="passcode.set($event)" />
            }
          }
        </div>
        <span class="er-gap" nz-checkbox [ngModel]="autoWipe()" (ngModelChange)="autoWipe.set($event)" data-test="auto-wipe">
          {{ 'erepair.gdpr.wipeOnInvoice' | translate }}
        </span>
      </nz-card>

      <nz-card class="er-gap" [nzTitle]="'erepair.section.checklistStep' | translate">
        <div class="er-waivers">
          <span nz-checkbox [ngModel]="liquid()" (ngModelChange)="liquid.set($event)" data-test="liquid">
            {{ 'erepair.waiver.liquid' | translate }}
          </span>
          <label>
            <nz-switch [ngModel]="untestable()" (ngModelChange)="untestable.set($event)" data-test="untestable"></nz-switch>
            {{ 'erepair.waiver.untestable' | translate }}
          </label>
        </div>
        <app-repair-checklist class="er-gap" [(results)]="checklist" [disabled]="untestable()"></app-repair-checklist>
      </nz-card>

      <nz-card class="er-gap" [nzTitle]="'erepair.section.signatureStep' | translate">
        <p class="hint">{{ 'erepair.waiver.statement' | translate }}</p>
        <app-repair-signature-pad [(value)]="signature"></app-repair-signature-pad>
      </nz-card>

      <div class="er-actions er-gap">
        <button nz-button nzType="primary" nzSize="large" type="button" data-test="submit" [disabled]="!canSubmit() || store.submitting()" [nzLoading]="store.submitting()" (click)="submit()">
          {{ 'erepair.action.submitIntake' | translate }}
        </button>
        @if (!canSubmit()) {
          <span class="hint" data-test="submit-hint">{{ blocker() | translate }}</span>
        }
      </div>
    }
  `,
})
export class RepairIntakeComponent implements OnInit {
  protected readonly store = inject(RepairIntakeStore);
  private readonly lookups = inject(RepairLookupStore);

  protected readonly deviceTypes = ER_DEVICE_TYPES;
  protected readonly fmiStatuses = ER_FMI_STATUSES;
  protected readonly damageTypes = ER_DAMAGE_TYPES;
  protected readonly channels = ER_CHANNELS;
  protected readonly promisedChoices = [30, 45, 60];
  protected readonly currency = 'EUR';

  private readonly imeiInput = viewChild<ElementRef<HTMLInputElement>>('imeiInput');

  readonly imeiRaw = signal('');
  readonly reading = computed(() => readImei(this.imeiRaw()));
  readonly deviceType = signal<ErDeviceType>('SMARTPHONE');
  readonly brand = signal('');
  readonly model = signal('');
  readonly fmi = signal<ErFmiStatus>('UNKNOWN');
  readonly damage = signal<ErDamageType>('SCREEN');
  readonly problem = signal('');
  readonly customerName = signal('');
  readonly phone = signal('');
  readonly email = signal('');
  readonly channel = signal<ErChannel>('sms');
  readonly quoted = signal(0);
  readonly express = signal(false);
  readonly promised = signal(45);
  readonly loanerId = signal<string | null>(null);
  readonly credentialMode = signal<CredentialMode>('pattern');
  readonly pattern = signal<number[]>([]);
  readonly passcode = signal('');
  readonly autoWipe = signal(true);
  readonly liquid = signal(false);
  readonly untestable = signal(false);
  readonly checklist = signal<ErChecklistResults>({});
  readonly signature = signal<string | null>(null);
  readonly selectedTier = signal<ErTier | null>(null);
  readonly feedback = signal<ErFeedback | null>(null);
  readonly printTarget = signal<PrintTarget>('both');

  readonly tiers = computed(() => this.store.lookup()?.tiers ?? []);
  readonly availableLoaners = computed(() => this.lookups.loaners().filter((loaner) => loaner.available));

  /** First reason the intake cannot be submitted yet, as a dictionary key. */
  readonly blocker = computed((): string => {
    if (!this.reading().valid) {
      return 'erepair.blocker.imei';
    }
    if (this.customerName().trim() === '') {
      return 'erepair.blocker.customer';
    }
    if (this.damage() === 'LIQUID' && !this.liquid()) {
      return 'erepair.blocker.liquid';
    }
    if (this.credentialMode() === 'pattern' && this.pattern().length > 0 && !isValidPattern(this.pattern())) {
      return 'erepair.blocker.pattern';
    }
    if (!this.untestable() && !isChecklistComplete(this.checklist())) {
      return 'erepair.blocker.checklist';
    }
    if (this.signature() === null) {
      return 'erepair.blocker.signature';
    }
    return '';
  });
  readonly canSubmit = computed(() => this.blocker() === '');

  private looked = '';

  constructor() {
    effect(() => {
      const reading = this.reading();
      if (reading.isImei && reading.valid && reading.value !== this.looked) {
        this.looked = reading.value;
        untracked(() => void this.store.lookupImei(reading.value));
      }
    });
    effect(() => {
      const found = this.store.lookup();
      if (found === null || !found.is_imei) {
        return;
      }
      untracked(() => {
        if (found.brand !== null && this.brand() === '') {
          this.brand.set(found.brand);
        }
        if (found.model !== null && this.model() === '') {
          this.model.set(found.model);
        }
        if (found.device_type !== null) {
          this.deviceType.set(found.device_type);
        }
      });
    });
  }

  ngOnInit(): void {
    void this.lookups.load();
    queueMicrotask(() => this.imeiInput()?.nativeElement.focus());
  }

  protected setDamage(type: ErDamageType): void {
    this.damage.set(type);
    if (type === 'LIQUID') {
      this.liquid.set(true);
    }
  }

  protected pickTier(tier: ErTier): void {
    this.selectedTier.set(tier);
    this.quoted.set(toNumber(tier.retail_price));
  }

  /** The request of the intake: the identifier is the one read from the scanner, the credentials are sent only in the mode picked. */
  buildPayload(): ErIntakePayload {
    const mode = this.credentialMode();
    const express = this.express();
    return {
      customer_name: this.customerName().trim(),
      customer_phone: this.phone().trim() || null,
      customer_email: this.email().trim() || null,
      notify_channel: this.channel(),
      device_type: this.deviceType(),
      device_brand: this.brand().trim() || null,
      device_model: this.model().trim() || null,
      imei_or_serial: this.reading().value,
      fmi_status: this.fmi(),
      damage_type: this.damage(),
      problem_description: this.problem().trim() || null,
      liquid_damage_no_warranty: this.liquid(),
      untestable_on_intake_blank_screen: this.untestable(),
      passcode: mode === 'pin' && this.passcode() !== '' ? this.passcode() : null,
      pattern: mode === 'pattern' && this.pattern().length > 0 ? this.pattern() : null,
      auto_wipe_on_pickup: this.autoWipe(),
      loaner_device_id: this.loanerId(),
      signature_image: this.signature() ?? '',
      promised_minutes: express ? this.promised() : null,
      quoted_amount: this.quoted(),
      currency: this.currency,
      checklist: this.checklist(),
    };
  }

  protected async submit(): Promise<void> {
    if (!this.canSubmit()) {
      return;
    }
    const outcome = await this.store.submit(this.buildPayload());
    this.feedback.set(feedbackOf(outcome, 'erepair.message.ticketCreated'));
  }

  protected print(target: PrintTarget): void {
    this.printTarget.set(target);
    setTimeout(() => window.print());
  }

  protected restart(): void {
    this.store.reset();
    this.imeiRaw.set('');
    this.brand.set('');
    this.model.set('');
    this.fmi.set('UNKNOWN');
    this.damage.set('SCREEN');
    this.problem.set('');
    this.customerName.set('');
    this.phone.set('');
    this.email.set('');
    this.quoted.set(0);
    this.express.set(false);
    this.loanerId.set(null);
    this.pattern.set([]);
    this.passcode.set('');
    this.liquid.set(false);
    this.untestable.set(false);
    this.checklist.set({});
    this.signature.set(null);
    this.selectedTier.set(null);
    this.feedback.set(null);
    this.looked = '';
    void this.lookups.load(true);
    queueMicrotask(() => this.imeiInput()?.nativeElement.focus());
  }
}
