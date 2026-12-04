import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  DOCK_DRIVER_LANGUAGES,
  DockDriverLanguage,
  DockKioskCredential,
  DockKioskPpe,
} from '@core';
import { timeOf } from '../dock-scheduling.util';
import {
  cameraScanSupported,
  credentialFrom,
  extractQrCode,
  idleExpired,
  KIOSK_SCAN_INTERVAL_MS,
  PPE_ITEMS,
  SAFETY_RULE_KEYS,
  stepIndex,
} from './dock-kiosk.logic';
import { DockKioskStore } from './dock-kiosk.store';
import { DockPublicI18n } from './dock-public-i18n';
import { DockSignaturePadComponent } from './dock-signature-pad.component';

interface BarcodeResult {
  rawValue: string;
}

interface BarcodeReader {
  detect(source: CanvasImageSource): Promise<BarcodeResult[]>;
}

type BarcodeReaderConstructor = new (options: { formats: string[] }) => BarcodeReader;

/**
 * Public touch kiosk of the gatehouse (`/public/dock-kiosk`): the driver picks a language, scans the QR code of the access pass (or types the
 * code, or the reference and the plate), checks the vehicle, accepts the safety rules with the protective equipment and a drawn signature, and
 * receives the waiting bay. The kiosk returns to the first step on its own after inactivity and after every completed check-in.
 */
@Component({
  selector: 'app-dock-kiosk',
  imports: [
    DockSignaturePadComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzSpinModule,
    NzStepsModule,
    NzTagModule,
  ],
  providers: [DockKioskStore, DockPublicI18n],
  host: {
    '(pointerdown)': 'touch()',
    '(keydown)': 'touch()',
  },
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: var(--ff-color-bg-layout, #f0f2f5);
      font-size: 20px;
    }
    .page {
      max-width: 1100px;
      margin: 0 auto;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
    }
    h1 {
      margin: 0;
      font-size: 32px;
    }
    .langs {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .langs button {
      min-width: 76px;
      min-height: 56px;
      font-size: 20px;
      font-weight: 700;
    }
    .card {
      background: var(--ff-color-bg-container, #fff);
      border: 1px solid var(--ff-color-border, #d9d9d9);
      border-radius: 12px;
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .card h2 {
      margin: 0;
      font-size: 26px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 20px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .field > span {
      font-size: 16px;
      color: var(--ff-color-text-secondary, #595959);
    }
    video {
      width: 100%;
      max-height: 320px;
      background: #000;
      border-radius: 8px;
    }
    .touch {
      min-height: 64px;
      font-size: 22px;
    }
    .rules {
      margin: 0;
      padding-left: 28px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .ppe {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
    }
    .summary {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 6px 20px;
      margin: 0;
    }
    .summary dt {
      color: var(--ff-color-text-secondary, #595959);
    }
    .summary dd {
      margin: 0;
      font-weight: 700;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .bay {
      font-size: 72px;
      font-weight: 800;
      text-align: center;
      letter-spacing: 3px;
    }
    .center {
      text-align: center;
    }
  `,
  template: `
    <div class="page">
      <header>
        <h1 data-test="title">{{ i18n.t('DOCK_SCHEDULING.KIOSK.TITLE') }}</h1>
        <div
          class="langs"
          role="group"
          [attr.aria-label]="i18n.t('DOCK_SCHEDULING.KIOSK.LANGUAGE')"
        >
          @for (code of languages; track code) {
            <button
              nz-button
              type="button"
              data-test="lang"
              [attr.data-lang]="code"
              [attr.aria-pressed]="i18n.locale() === code"
              [nzType]="i18n.locale() === code ? 'primary' : 'default'"
              [attr.title]="i18n.t('DOCK_SCHEDULING.KIOSK.LANG.' + code)"
              (click)="setLanguage(code)"
            >
              {{ code.toUpperCase() }}
            </button>
          }
        </div>
      </header>

      <nz-steps [nzCurrent]="current()" nzSize="default">
        <nz-step [nzTitle]="i18n.t('DOCK_SCHEDULING.KIOSK.STEP_SCAN')"></nz-step>
        <nz-step [nzTitle]="i18n.t('DOCK_SCHEDULING.KIOSK.STEP_VERIFY')"></nz-step>
        <nz-step [nzTitle]="i18n.t('DOCK_SCHEDULING.KIOSK.STEP_SAFETY')"></nz-step>
        <nz-step [nzTitle]="i18n.t('DOCK_SCHEDULING.KIOSK.STEP_DONE')"></nz-step>
      </nz-steps>

      @if (i18n.failed() && !i18n.ready()) {
        <nz-alert
          nzType="error"
          nzShowIcon
          data-test="dictionary-error"
          [nzMessage]="i18n.t('DOCK_SCHEDULING.KIOSK.ERR.generic')"
        ></nz-alert>
      }
      @if (cameraError()) {
        <nz-alert
          nzType="warning"
          nzShowIcon
          data-test="camera-error"
          [nzMessage]="i18n.t('DOCK_SCHEDULING.KIOSK.ERR.camera')"
        ></nz-alert>
      }
      @if (store.errorKey(); as key) {
        <nz-alert
          nzType="error"
          nzShowIcon
          nzCloseable
          data-test="error"
          [nzMessage]="i18n.t(key)"
          [nzDescription]="store.errorDetail()"
          (nzOnClose)="store.clearError()"
        ></nz-alert>
      }

      <nz-spin [nzSpinning]="store.busy()">
        @switch (store.step()) {
          @case ('scan') {
            <section class="card" data-test="step-scan">
              <h2>{{ i18n.t('DOCK_SCHEDULING.KIOSK.SCAN_TITLE') }}</h2>
              <p>{{ i18n.t('DOCK_SCHEDULING.KIOSK.SCAN_HINT') }}</p>
              <div class="grid">
                <div class="field">
                  @if (cameraSupported) {
                    @if (scanning()) {
                      <video #video autoplay playsinline muted data-test="camera"></video>
                      <button
                        nz-button
                        class="touch"
                        type="button"
                        data-test="stop-camera"
                        (click)="stopCamera()"
                      >
                        {{ i18n.t('DOCK_SCHEDULING.KIOSK.STOP_CAMERA') }}
                      </button>
                    } @else {
                      <button
                        nz-button
                        nzType="primary"
                        class="touch"
                        type="button"
                        data-test="start-camera"
                        (click)="startCamera()"
                      >
                        {{ i18n.t('DOCK_SCHEDULING.KIOSK.START_CAMERA') }}
                      </button>
                    }
                  } @else {
                    <p class="hint" data-test="no-camera">
                      {{ i18n.t('DOCK_SCHEDULING.KIOSK.NO_CAMERA') }}
                    </p>
                  }
                  <label class="field">
                    <span>{{ i18n.t('DOCK_SCHEDULING.KIOSK.MANUAL_CODE') }}</span>
                    <input
                      nz-input
                      nzSize="large"
                      data-test="manual-code"
                      autocomplete="off"
                      autocapitalize="characters"
                      [(ngModel)]="code"
                      (keydown.enter)="lookupCode()"
                    />
                  </label>
                  <button
                    nz-button
                    nzType="primary"
                    class="touch"
                    type="button"
                    data-test="lookup-code"
                    [disabled]="code.trim() === ''"
                    (click)="lookupCode()"
                  >
                    {{ i18n.t('DOCK_SCHEDULING.KIOSK.FIND') }}
                  </button>
                </div>
                <div class="field">
                  <label class="field">
                    <span>{{ i18n.t('DOCK_SCHEDULING.KIOSK.REFERENCE') }}</span>
                    <input
                      nz-input
                      nzSize="large"
                      data-test="reference"
                      autocomplete="off"
                      [(ngModel)]="reference"
                    />
                  </label>
                  <label class="field">
                    <span>{{ i18n.t('DOCK_SCHEDULING.KIOSK.PLATE') }}</span>
                    <input
                      nz-input
                      nzSize="large"
                      data-test="plate"
                      autocomplete="off"
                      autocapitalize="characters"
                      [(ngModel)]="plate"
                      (keydown.enter)="lookupReference()"
                    />
                  </label>
                  <button
                    nz-button
                    nzType="primary"
                    class="touch"
                    type="button"
                    data-test="lookup-reference"
                    [disabled]="reference.trim() === '' || plate.trim() === ''"
                    (click)="lookupReference()"
                  >
                    {{ i18n.t('DOCK_SCHEDULING.KIOSK.FIND') }}
                  </button>
                </div>
              </div>
            </section>
          }
          @case ('verify') {
            @if (store.appointment(); as appointment) {
              <section class="card" data-test="step-verify">
                <h2>{{ i18n.t('DOCK_SCHEDULING.KIOSK.VERIFY_TITLE') }}</h2>
                <dl class="summary">
                  <dt>{{ i18n.t('DOCK_SCHEDULING.KIOSK.REFERENCE') }}</dt>
                  <dd>{{ appointment.booking_reference }}</dd>
                  <dt>{{ i18n.t('DOCK_SCHEDULING.KIOSK.PLATE') }}</dt>
                  <dd>
                    {{ appointment.tractor_plate ?? '' }} {{ appointment.trailer_plate ?? '' }}
                  </dd>
                  <dt>{{ i18n.t('DOCK_SCHEDULING.KIOSK.CARRIER') }}</dt>
                  <dd>{{ appointment.carrier_company_name ?? '' }}</dd>
                  <dt>{{ i18n.t('DOCK_SCHEDULING.KIOSK.DRIVER') }}</dt>
                  <dd>{{ appointment.driver_name ?? '' }}</dd>
                  <dt>{{ i18n.t('DOCK_SCHEDULING.KIOSK.SLOT') }}</dt>
                  <dd>
                    {{ time(appointment.scheduled_start_at) }}–{{
                      time(appointment.scheduled_end_at)
                    }}
                  </dd>
                  @if (appointment.dock) {
                    <dt>{{ i18n.t('DOCK_SCHEDULING.KIOSK.DOCK') }}</dt>
                    <dd>{{ appointment.dock.code }}</dd>
                  }
                </dl>
                <div>
                  @if (appointment.is_early) {
                    <nz-tag nzColor="gold" data-test="early">{{
                      i18n.t('DOCK_SCHEDULING.KIOSK.EARLY')
                    }}</nz-tag>
                  }
                  @if (appointment.is_late) {
                    <nz-tag nzColor="orange" data-test="late">
                      {{
                        i18n.t('DOCK_SCHEDULING.KIOSK.LATE', { minutes: appointment.delay_minutes })
                      }}
                    </nz-tag>
                  }
                </div>
                <div class="actions">
                  <button
                    nz-button
                    class="touch"
                    type="button"
                    data-test="back"
                    (click)="store.back()"
                  >
                    {{ i18n.t('DOCK_SCHEDULING.KIOSK.BACK') }}
                  </button>
                  <button
                    nz-button
                    nzType="primary"
                    class="touch"
                    type="button"
                    data-test="confirm-vehicle"
                    [disabled]="!store.canContinue()"
                    (click)="store.confirmVehicle()"
                  >
                    {{ i18n.t('DOCK_SCHEDULING.KIOSK.CONFIRM_VEHICLE') }}
                  </button>
                </div>
              </section>
            }
          }
          @case ('safety') {
            <section class="card" data-test="step-safety">
              <h2>{{ i18n.t('DOCK_SCHEDULING.KIOSK.SAFETY_TITLE') }}</h2>
              <p>{{ i18n.t('DOCK_SCHEDULING.KIOSK.SAFETY_INTRO') }}</p>
              <ol class="rules" data-test="rules">
                @for (key of ruleKeys; track key) {
                  <li>{{ i18n.t(key) }}</li>
                }
              </ol>
              <h3>{{ i18n.t('DOCK_SCHEDULING.KIOSK.PPE_TITLE') }}</h3>
              <div class="ppe" data-test="ppe">
                @for (item of ppeItems; track item.field) {
                  <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                  <label
                    nz-checkbox
                    [ngModel]="store.ppe()[item.field]"
                    (ngModelChange)="setPpe(item.field, $event)"
                    [attr.data-test]="'ppe-' + item.field"
                  >
                    {{ i18n.t(item.key) }}
                  </label>
                }
              </div>
              <h3>{{ i18n.t('DOCK_SCHEDULING.KIOSK.SIGNATURE_TITLE') }}</h3>
              <app-dock-signature-pad
                [label]="i18n.t('DOCK_SCHEDULING.KIOSK.SIGNATURE_LABEL')"
                [hint]="i18n.t('DOCK_SCHEDULING.KIOSK.SIGNATURE_HINT')"
                [clearLabel]="i18n.t('DOCK_SCHEDULING.KIOSK.SIGNATURE_CLEAR')"
                (signed)="store.setSignature($event)"
              />
              <div class="actions">
                <button
                  nz-button
                  class="touch"
                  type="button"
                  data-test="back"
                  (click)="store.back()"
                >
                  {{ i18n.t('DOCK_SCHEDULING.KIOSK.BACK') }}
                </button>
                <button
                  nz-button
                  nzType="primary"
                  class="touch"
                  type="button"
                  data-test="check-in"
                  [disabled]="!store.readyToSign()"
                  (click)="checkIn()"
                >
                  {{ i18n.t('DOCK_SCHEDULING.KIOSK.CHECK_IN') }}
                </button>
              </div>
            </section>
          }
          @case ('done') {
            <section class="card center" data-test="step-done">
              <h2>{{ i18n.t('DOCK_SCHEDULING.KIOSK.DONE_TITLE') }}</h2>
              @if (store.result(); as result) {
                <p>{{ i18n.t('DOCK_SCHEDULING.KIOSK.DONE_BAY') }}</p>
                <div class="bay" data-test="bay">{{ result.waiting_bay ?? '-' }}</div>
                <p>
                  <strong>{{ result.tractor_plate ?? result.booking_reference }}</strong>
                </p>
              }
              @if (store.message(); as message) {
                <p data-test="message">{{ message }}</p>
              }
              <p>{{ i18n.t('DOCK_SCHEDULING.KIOSK.DONE_HINT') }}</p>
              <div class="actions">
                <button
                  nz-button
                  nzType="primary"
                  class="touch"
                  type="button"
                  data-test="new-check-in"
                  (click)="restart()"
                >
                  {{ i18n.t('DOCK_SCHEDULING.KIOSK.NEW_CHECK_IN') }}
                </button>
              </div>
            </section>
          }
        }
      </nz-spin>
    </div>
  `,
})
export class DockKioskComponent implements OnInit {
  protected readonly store = inject(DockKioskStore);
  protected readonly i18n = inject(DockPublicI18n);
  private readonly destroyRef = inject(DestroyRef);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');

  protected readonly languages = DOCK_DRIVER_LANGUAGES;
  protected readonly ruleKeys = SAFETY_RULE_KEYS;
  protected readonly ppeItems = PPE_ITEMS;
  protected readonly cameraSupported = cameraScanSupported();

  protected readonly current = computed(() => stepIndex(this.store.step()));
  protected readonly scanning = signal(false);
  protected readonly cameraError = signal(false);

  protected code = '';
  protected reference = '';
  protected plate = '';

  private lastTouch = Date.now();
  private stream: MediaStream | null = null;
  private scanTimer: ReturnType<typeof setInterval> | null = null;

  async ngOnInit(): Promise<void> {
    await this.i18n.load('kiosk', this.i18n.locale());
    const idle = setInterval(() => this.watchIdle(), 1000);
    this.destroyRef.onDestroy(() => {
      clearInterval(idle);
      this.stopCamera();
    });
  }

  /** Any touch or key press keeps the check-in alive. */
  protected touch(): void {
    this.lastTouch = Date.now();
  }

  protected time(iso: string | null): string {
    return timeOf(iso);
  }

  protected setLanguage(code: DockDriverLanguage): void {
    void this.i18n.setLocale(code);
  }

  protected setPpe(field: keyof DockKioskPpe, value: boolean): void {
    this.store.setPpe(field, value);
  }

  protected async lookupCode(): Promise<void> {
    const credential = credentialFrom({ code: this.code, reference: '', plate: '' });
    if (credential) {
      await this.find(credential);
    }
  }

  protected async lookupReference(): Promise<void> {
    const credential = credentialFrom({ code: '', reference: this.reference, plate: this.plate });
    if (credential) {
      await this.find(credential);
    }
  }

  protected async checkIn(): Promise<void> {
    await this.store.checkIn(this.i18n.locale(), this.i18n.version() ?? '1');
  }

  protected restart(): void {
    this.stopCamera();
    this.code = '';
    this.reference = '';
    this.plate = '';
    this.store.reset();
    this.touch();
  }

  protected async startCamera(): Promise<void> {
    this.cameraError.set(false);
    const Detector = (window as unknown as { BarcodeDetector?: BarcodeReaderConstructor })
      .BarcodeDetector;
    if (!Detector) {
      this.cameraError.set(true);
      return;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      this.scanning.set(true);
      // The video element exists once the view rendered the `scanning` branch.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      const element = this.video()?.nativeElement;
      if (!element) {
        this.stopCamera();
        return;
      }
      element.srcObject = this.stream;
      await element.play().catch(() => undefined);
      const detector = new Detector({ formats: ['qr_code'] });
      this.scanTimer = setInterval(
        () => void this.scanFrame(detector, element),
        KIOSK_SCAN_INTERVAL_MS,
      );
    } catch {
      this.stopCamera();
      this.cameraError.set(true);
    }
  }

  protected stopCamera(): void {
    if (this.scanTimer !== null) {
      clearInterval(this.scanTimer);
      this.scanTimer = null;
    }
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.scanning.set(false);
  }

  private async scanFrame(detector: BarcodeReader, element: HTMLVideoElement): Promise<void> {
    try {
      const codes = await detector.detect(element);
      const raw = codes[0]?.rawValue;
      if (raw) {
        this.stopCamera();
        await this.find({ qr_code: extractQrCode(raw) });
      }
    } catch {
      // A frame that cannot be read is skipped; the next one is tried.
    }
  }

  private async find(credential: DockKioskCredential): Promise<void> {
    this.touch();
    await this.store.lookup(credential);
  }

  /** Drops an unfinished check-in after the idle time and the confirmation after its display time. */
  private watchIdle(): void {
    if (idleExpired(this.store.step(), Date.now() - this.lastTouch)) {
      this.restart();
    }
  }
}
