import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { ElectronicSignatureApiService } from '@core/api/electronic-signature-api.service';
import { TranslateService } from '@core/i18n/i18n.service';
import {
  ESIG_ID_DOCUMENT_TYPES,
  EsigGraphometricIdentity,
  EsigGraphometricStroke,
  EsigIdDocumentType,
  EsigLevel,
  EsigRecipient,
} from '@core/models/electronic-signature.model';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import {
  canSubmitGraphometric,
  failureOf,
  graphometricPayloadOf,
  isGraphometricComplete,
  strokePointOf,
} from './e-signature.util';

const CANVAS_WIDTH = 640;
const CANVAS_HEIGHT = 240;

/**
 * In-person capture of a handwritten (graphometric) signature on a tablet or a pen display: the pointer events of the canvas
 * (position, pressure, time, pen tilt and the index of each pen-down) are recorded and sent with the visual signature, the two
 * consents the operator confirms and, from the advanced tier on, the identity document of the signer. The recipient's identity
 * check has to be `graphometric_tablet`, which only the built-in engine supports.
 */
@Component({
  selector: 'app-graphometric-capture',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    TranslatePipe,
  ],
  template: `
    <nz-modal
      [nzVisible]="recipient() !== null"
      [nzTitle]="
        'signatures.graphometric.title' | translate: { name: recipient()?.full_name ?? '' }
      "
      [nzWidth]="720"
      [nzFooter]="footer"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'signatures.graphometric.instructions' | translate }}</p>
        @if (error(); as failure) {
          <nz-alert class="feedback" nzType="error" nzShowIcon [nzMessage]="failure | translate">
          </nz-alert>
        }
        <canvas
          #pad
          class="pad"
          [attr.width]="width"
          [attr.height]="height"
          [attr.aria-label]="'signatures.graphometric.pad' | translate"
          (pointerdown)="onDown($event)"
          (pointermove)="onMove($event)"
          (pointerup)="onUp($event)"
          (pointercancel)="onUp($event)"
        ></canvas>
        @if (points().length > 0 && !pressureSupported()) {
          <p class="hint">{{ 'signatures.graphometric.noPressure' | translate }}</p>
        }
        @if (points().length > 0 && !drawingComplete()) {
          <p class="hint">{{ 'signatures.graphometric.tooShort' | translate }}</p>
        }

        @if (needsIdentity()) {
          <div class="identity">
            <label class="field" for="esig-gm-id-type">
              <span>{{ 'signatures.graphometric.idDocumentType' | translate }}</span>
              <nz-select
                nzId="esig-gm-id-type"
                [ngModel]="idType()"
                (ngModelChange)="idType.set($event)"
              >
                @for (type of idTypes; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="'signatures.idDocument.' + type | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="esig-gm-id-number">
              <span>{{ 'signatures.graphometric.idDocumentNumber' | translate }}</span>
              <input
                nz-input
                id="esig-gm-id-number"
                maxlength="64"
                [ngModel]="idNumber()"
                (ngModelChange)="idNumber.set($event)"
              />
            </label>
            <label class="field" for="esig-gm-fiscal">
              <span>{{ 'signatures.graphometric.fiscalCode' | translate }}</span>
              <input
                nz-input
                id="esig-gm-fiscal"
                maxlength="32"
                [ngModel]="fiscalCode()"
                (ngModelChange)="fiscalCode.set($event)"
              />
            </label>
          </div>
        }

        <label
          for="esig-gm-consent-terms"
          nzId="esig-gm-consent-terms"
          nz-checkbox
          [ngModel]="consentTerms()"
          (ngModelChange)="consentTerms.set($event)"
          >{{ 'signatures.graphometric.consentTerms' | translate }}</label
        >
        <label
          for="esig-gm-consent-legal"
          nzId="esig-gm-consent-legal"
          nz-checkbox
          [ngModel]="consentLegal()"
          (ngModelChange)="consentLegal.set($event)"
          >{{ 'signatures.graphometric.consentLegal' | translate }}</label
        >
      </ng-container>
    </nz-modal>
    <ng-template #footer>
      <button nz-button type="button" (click)="close()">
        {{ 'signatures.action.cancel' | translate }}
      </button>
      <button nz-button type="button" [disabled]="points().length === 0" (click)="clear()">
        {{ 'signatures.graphometric.clear' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        [nzLoading]="submitting()"
        [disabled]="!canSubmit()"
        (click)="submit()"
      >
        {{ 'signatures.graphometric.submit' | translate }}
      </button>
    </ng-template>
  `,
  styles: `
    .pad {
      display: block;
      width: 100%;
      max-width: 640px;
      aspect-ratio: 640 / 240;
      border: 1px dashed var(--ant-color-border, #d9d9d9);
      border-radius: 6px;
      background: #fff;
      touch-action: none;
      cursor: crosshair;
    }

    .hint {
      color: var(--ant-color-text-secondary, #6b7280);
      font-size: 12px;
    }

    .feedback {
      margin-bottom: 12px;
    }

    .identity {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0 12px;
      margin: 12px 0;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    label[nz-checkbox] {
      display: block;
      margin: 4px 0;
    }
  `,
})
export class GraphometricCaptureComponent {
  private readonly api = inject(ElectronicSignatureApiService);
  private readonly toast = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  private readonly pad = viewChild<ElementRef<HTMLCanvasElement>>('pad');

  /** The recipient that signs on the tablet; null keeps the modal closed. */
  readonly recipient = input<EsigRecipient | null>(null);
  readonly envelopeId = input<string | null>(null);
  /** The tier of the envelope: from the advanced one on the identity document is required. */
  readonly requiredLevel = input<EsigLevel>('FES');

  readonly closed = output<void>();
  /** The signature was recorded: the envelope has to be reloaded. */
  readonly signed = output<void>();

  protected readonly width = CANVAS_WIDTH;
  protected readonly height = CANVAS_HEIGHT;
  protected readonly idTypes = ESIG_ID_DOCUMENT_TYPES;

  protected readonly points = signal<EsigGraphometricStroke[]>([]);
  protected readonly pressureSupported = signal(false);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly consentTerms = signal(false);
  protected readonly consentLegal = signal(false);
  protected readonly idType = signal<EsigIdDocumentType | null>(null);
  protected readonly idNumber = signal('');
  protected readonly fiscalCode = signal('');

  protected readonly needsIdentity = computed(() => this.requiredLevel() !== 'FES');
  protected readonly identity = computed<EsigGraphometricIdentity | null>(() => {
    const type = this.idType();
    return {
      ...(type === null ? {} : { id_document_type: type }),
      id_document_number: this.idNumber(),
      fiscal_code: this.fiscalCode(),
    };
  });
  protected readonly drawingComplete = computed(() => isGraphometricComplete(this.points()));
  protected readonly canSubmit = computed(() =>
    canSubmitGraphometric(
      this.points(),
      {
        consentTerms: this.consentTerms(),
        consentLegal: this.consentLegal(),
        identity: this.identity(),
      },
      this.requiredLevel(),
    ),
  );

  private drawing = false;
  private startedAt = 0;
  private pointerType = 'mouse';
  private strokeIndex = -1;
  private last: EsigGraphometricStroke | null = null;

  protected onDown(event: PointerEvent): void {
    const canvas = this.pad()?.nativeElement;
    if (canvas === undefined) {
      return;
    }
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    this.drawing = true;
    this.pointerType = event.pointerType || 'mouse';
    this.strokeIndex += 1;
    if (this.points().length === 0) {
      this.startedAt = event.timeStamp;
    }
    this.last = this.record(event, canvas);
  }

  protected onMove(event: PointerEvent): void {
    const canvas = this.pad()?.nativeElement;
    if (!this.drawing || canvas === undefined) {
      return;
    }
    event.preventDefault();
    const previous = this.last;
    const point = this.record(event, canvas);
    this.stroke(canvas, previous, point);
    this.last = point;
  }

  protected onUp(event: PointerEvent): void {
    if (this.drawing) {
      this.drawing = false;
      this.last = null;
      this.pad()?.nativeElement.releasePointerCapture?.(event.pointerId);
    }
  }

  protected clear(): void {
    const canvas = this.pad()?.nativeElement;
    canvas?.getContext('2d')?.clearRect(0, 0, this.width, this.height);
    this.points.set([]);
    this.pressureSupported.set(false);
    this.last = null;
    this.drawing = false;
    this.strokeIndex = -1;
  }

  protected close(): void {
    this.clear();
    this.error.set(null);
    this.consentTerms.set(false);
    this.consentLegal.set(false);
    this.idType.set(null);
    this.idNumber.set('');
    this.fiscalCode.set('');
    this.closed.emit();
  }

  protected async submit(): Promise<void> {
    const recipient = this.recipient();
    const envelopeId = this.envelopeId();
    if (recipient === null || envelopeId === null || !this.canSubmit()) {
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(
        this.api.signGraphometric(
          envelopeId,
          recipient.id,
          graphometricPayloadOf(
            this.points(),
            { width: this.width, height: this.height },
            { name: this.pointerType, pressure_supported: this.pressureSupported() },
            {
              image: this.image(),
              consentTerms: this.consentTerms(),
              consentLegal: this.consentLegal(),
              identity: this.needsIdentity() ? this.identity() : null,
            },
          ),
        ),
      );
      this.toast.success(this.i18n.instant('signatures.graphometric.saved'));
      this.close();
      this.signed.emit();
    } catch (failure) {
      this.error.set((await failureOf(failure)).errorKey);
    } finally {
      this.submitting.set(false);
    }
  }

  /** The drawn signature as a PNG data URL; null where the canvas cannot be exported. */
  private image(): string | null {
    try {
      return this.pad()?.nativeElement.toDataURL('image/png') ?? null;
    } catch {
      return null;
    }
  }

  /** Stores the sample in canvas pixels (the canvas can be shown smaller than its pixel size). */
  private record(event: PointerEvent, canvas: HTMLCanvasElement): EsigGraphometricStroke {
    const rect = canvas.getBoundingClientRect();
    const scale = rect.width > 0 ? canvas.width / rect.width : 1;
    const point = strokePointOf(
      {
        clientX: event.clientX,
        clientY: event.clientY,
        pressure: event.pressure,
        pointerType: event.pointerType,
        tiltX: event.tiltX,
        tiltY: event.tiltY,
      },
      rect,
      this.startedAt,
      event.timeStamp,
      scale,
      this.strokeIndex,
    );
    if (event.pointerType !== 'mouse' && event.pressure > 0 && event.pressure !== 0.5) {
      this.pressureSupported.set(true);
    }
    this.points.update((list) => [...list, point]);
    return point;
  }

  private stroke(
    canvas: HTMLCanvasElement,
    from: EsigGraphometricStroke | null,
    to: EsigGraphometricStroke,
  ): void {
    const context = canvas.getContext('2d');
    if (context === null || from === null) {
      return;
    }
    context.lineCap = 'round';
    context.strokeStyle = '#111827';
    context.lineWidth = 1 + to.pressure * 3;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  }
}
