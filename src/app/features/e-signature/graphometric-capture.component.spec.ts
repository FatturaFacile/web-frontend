import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ElectronicSignatureApiService } from '@core/api/electronic-signature-api.service';
import { I18nService, TranslateService } from '@core/i18n/i18n.service';
import {
  EsigGraphometricIdentity,
  EsigGraphometricPayload,
  EsigGraphometricStroke,
  EsigIdDocumentType,
  EsigLevel,
  EsigRecipient,
} from '@core/models/electronic-signature.model';
import { GraphometricCaptureComponent } from './graphometric-capture.component';

interface CaptureHandles {
  points: { (): EsigGraphometricStroke[]; set(v: EsigGraphometricStroke[]): void };
  pressureSupported: { (): boolean; set(v: boolean): void };
  submitting: () => boolean;
  error: { (): string | null; set(v: string | null): void };
  consentTerms: { (): boolean; set(v: boolean): void };
  consentLegal: { (): boolean; set(v: boolean): void };
  idType: { (): EsigIdDocumentType | null; set(v: EsigIdDocumentType | null): void };
  idNumber: { (): string; set(v: string): void };
  fiscalCode: { (): string; set(v: string): void };
  needsIdentity: () => boolean;
  identity: () => EsigGraphometricIdentity | null;
  drawingComplete: () => boolean;
  canSubmit: () => boolean;
  onDown(event: PointerEvent): void;
  onMove(event: PointerEvent): void;
  onUp(event: PointerEvent): void;
  clear(): void;
  close(): void;
  submit(): Promise<void>;
}

interface MockCanvasContext {
  lineCap: CanvasLineCap;
  strokeStyle: string;
  lineWidth: number;
  clearRect: ReturnType<typeof vi.fn>;
  beginPath: ReturnType<typeof vi.fn>;
  moveTo: ReturnType<typeof vi.fn>;
  lineTo: ReturnType<typeof vi.fn>;
  stroke: ReturnType<typeof vi.fn>;
}

const RECIPIENT: EsigRecipient = {
  id: 'rec-1',
  signing_order: 1,
  role: 'SIGNER',
  full_name: 'Mario Rossi',
  email: 'mario.rossi@example.com',
  phone: null,
  auth_method: 'graphometric_tablet',
  signature_box: null,
  status: 'pending',
  notified_at: null,
  viewed_at: null,
  signed_at: null,
  declined_at: null,
  decline_reason: null,
  certificate_serial: null,
  signature_method: null,
};

function makePointerEvent(overrides: Partial<PointerEvent> = {}): PointerEvent {
  return {
    pointerId: 1,
    clientX: 100,
    clientY: 50,
    pressure: 0.5,
    pointerType: 'mouse',
    tiltX: 0,
    tiltY: 0,
    timeStamp: 1000,
    preventDefault: vi.fn(),
    ...overrides,
  } as unknown as PointerEvent;
}

function makeMockContext(): MockCanvasContext {
  return {
    lineCap: 'butt',
    strokeStyle: '',
    lineWidth: 1,
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
  };
}

function mockCanvasElement(
  canvas: HTMLCanvasElement,
  options: {
    context?: MockCanvasContext | null;
    rectWidth?: number;
    toDataUrlResult?: string | (() => string);
    withPointerCapture?: boolean;
  } = {},
): MockCanvasContext | null {
  const context = options.context === undefined ? makeMockContext() : options.context;
  const rectWidth = options.rectWidth ?? 640;

  vi.spyOn(canvas, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
    left: 10,
    top: 20,
    right: 10 + rectWidth,
    bottom: 260,
    width: rectWidth,
    height: 240,
    x: 10,
    y: 20,
    toJSON: () => ({}),
  });

  if (typeof options.toDataUrlResult === 'function') {
    vi.spyOn(canvas, 'toDataURL').mockImplementation(options.toDataUrlResult);
  } else {
    vi.spyOn(canvas, 'toDataURL').mockReturnValue(
      options.toDataUrlResult ?? 'data:image/png;base64,MOCK',
    );
  }

  if (options.withPointerCapture !== false) {
    canvas.setPointerCapture = vi.fn();
    canvas.releasePointerCapture = vi.fn();
  }

  return context;
}

function drawCompleteSignature(
  handles: CaptureHandles,
  pointerType = 'pen',
  pressure = 0.7,
): void {
  handles.onDown(
    makePointerEvent({
      clientX: 20,
      clientY: 30,
      pressure,
      pointerType,
      tiltX: 5,
      tiltY: -3,
      timeStamp: 1000,
    }),
  );
  for (let i = 1; i <= 8; i++) {
    handles.onMove(
      makePointerEvent({
        clientX: 20 + i * 10,
        clientY: 30 + i * 5,
        pressure,
        pointerType,
        tiltX: 5,
        tiltY: -3,
        timeStamp: 1000 + i * 25,
      }),
    );
  }
  handles.onUp(makePointerEvent({ timeStamp: 1200 }));
}

describe('GraphometricCaptureComponent', () => {
  let api: { signGraphometric: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn> };
  let i18n: {
    translate: ReturnType<typeof vi.fn>;
    instant: ReturnType<typeof vi.fn>;
    currentLanguage: ReturnType<typeof vi.fn>;
  };

  async function createFixture(options?: {
    recipient?: EsigRecipient | null;
    envelopeId?: string | null;
    requiredLevel?: EsigLevel;
  }): Promise<{
    fixture: ComponentFixture<GraphometricCaptureComponent>;
    handles: CaptureHandles;
  }> {
    const fixture = TestBed.createComponent(GraphometricCaptureComponent);
    fixture.componentRef.setInput(
      'recipient',
      options && 'recipient' in options ? options.recipient : RECIPIENT,
    );
    fixture.componentRef.setInput(
      'envelopeId',
      options && 'envelopeId' in options ? options.envelopeId : 'env-1',
    );
    fixture.componentRef.setInput('requiredLevel', options?.requiredLevel ?? 'FES');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return {
      fixture,
      handles: fixture.componentInstance as unknown as CaptureHandles,
    };
  }

  function findCanvas(): HTMLCanvasElement {
    const canvas = document.querySelector('canvas.pad') as HTMLCanvasElement | null;
    if (!canvas) {
      throw new Error('Expected canvas.pad to be rendered inside the modal');
    }
    return canvas;
  }

  beforeEach(() => {
    api = {
      signGraphometric: vi.fn(() => of({ data: { recipient: RECIPIENT } })),
    };
    toast = {
      success: vi.fn(),
    };
    i18n = {
      translate: vi.fn((key: string) => key),
      instant: vi.fn((key: string) => key),
      currentLanguage: vi.fn(() => 'en'),
    };

    TestBed.configureTestingModule({
      imports: [GraphometricCaptureComponent],
      providers: [
        { provide: ElectronicSignatureApiService, useValue: api },
        { provide: NzMessageService, useValue: toast },
        { provide: TranslateService, useValue: i18n },
        { provide: I18nService, useValue: i18n },
      ],
    });
  });

  it('safely handles pointer, clear, and submit actions when modal is closed and canvas is absent', async () => {
    const { handles } = await createFixture({ recipient: null, envelopeId: null });

    expect(handles.needsIdentity()).toBe(false);
    expect(handles.canSubmit()).toBe(false);

    const event = makePointerEvent();
    handles.onDown(event);
    handles.onMove(event);
    handles.onUp(event);
    handles.clear();
    await handles.submit();

    expect(handles.points()).toEqual([]);
    expect(api.signGraphometric).not.toHaveBeenCalled();
  });

  it('renders canvas when recipient is provided and records scaled pointer strokes', async () => {
    const { fixture, handles } = await createFixture();
    const canvas = findCanvas();
    const ctx = mockCanvasElement(canvas, { rectWidth: 320 });

    const downEvent = makePointerEvent({
      clientX: 20,
      clientY: 30,
      pressure: 0.75,
      pointerType: 'pen',
      tiltX: 12,
      tiltY: -6,
      timeStamp: 1000,
    });
    handles.onDown(downEvent);

    expect(downEvent.preventDefault).toHaveBeenCalledOnce();
    expect(canvas.setPointerCapture).toHaveBeenCalledWith(1);
    expect(handles.pressureSupported()).toBe(true);
    expect(handles.points()).toHaveLength(1);
    expect(handles.points()[0]).toEqual({
      x: 20, // (20 - 10) * (640 / 320)
      y: 20, // (30 - 20) * (640 / 320)
      pressure: 0.75,
      t: 0,
      stroke: 0,
      tilt_x: 12,
      tilt_y: -6,
    });

    const moveEvent = makePointerEvent({
      clientX: 35,
      clientY: 45,
      pressure: 0.8,
      pointerType: 'pen',
      timeStamp: 1100,
    });
    handles.onMove(moveEvent);

    expect(moveEvent.preventDefault).toHaveBeenCalledOnce();
    expect(ctx?.beginPath).toHaveBeenCalledOnce();
    expect(ctx?.moveTo).toHaveBeenCalledWith(20, 20);
    expect(ctx?.lineTo).toHaveBeenCalledWith(50, 50);
    expect(ctx?.stroke).toHaveBeenCalledOnce();
    expect(ctx?.lineCap).toBe('round');
    expect(ctx?.strokeStyle).toBe('#111827');
    expect(ctx?.lineWidth).toBeCloseTo(1 + 0.8 * 3);

    handles.onUp(makePointerEvent({ pointerId: 1 }));
    expect(canvas.releasePointerCapture).toHaveBeenCalledWith(1);

    // Move and up after pointer up are ignored
    handles.onMove(makePointerEvent({ clientX: 60, clientY: 60, timeStamp: 1200 }));
    handles.onUp(makePointerEvent({ pointerId: 1 }));
    expect(handles.points()).toHaveLength(2);

    // Second stroke increments strokeIndex and preserves initial startedAt
    handles.onDown(
      makePointerEvent({
        clientX: 40,
        clientY: 50,
        pressure: 0.6,
        pointerType: 'pen',
        timeStamp: 1300,
      }),
    );
    expect(handles.points()[2].stroke).toBe(1);
    expect(handles.points()[2].t).toBe(300);

    fixture.detectChanges();
  });

  it('uses scale 1 when bounding rect width is zero and defaults empty pointerType to mouse', async () => {
    const { handles } = await createFixture();
    const canvas = findCanvas();
    mockCanvasElement(canvas, { rectWidth: 0, withPointerCapture: false });

    handles.onDown(
      makePointerEvent({
        clientX: 25,
        clientY: 35,
        pressure: 0,
        pointerType: '',
        timeStamp: 500,
      }),
    );

    expect(handles.points()[0]).toEqual({
      x: 15,
      y: 15,
      pressure: 0.5,
      t: 0,
      stroke: 0,
    });
    expect(handles.pressureSupported()).toBe(false);

    handles.onUp(makePointerEvent());
  });

  it('shows noPressure and tooShort hints for incomplete mouse strokes and handles null 2d context', async () => {
    const { fixture, handles } = await createFixture();
    const canvas = findCanvas();
    mockCanvasElement(canvas, { context: null });

    handles.onDown(makePointerEvent({ pointerType: 'mouse', pressure: 0.8, timeStamp: 100 }));
    handles.onMove(makePointerEvent({ pointerType: 'mouse', pressure: 0.8, timeStamp: 120 }));
    handles.onUp(makePointerEvent());

    fixture.detectChanges();

    expect(handles.pressureSupported()).toBe(false);
    expect(handles.drawingComplete()).toBe(false);
    const bodyText = document.body.textContent ?? '';
    expect(bodyText).toContain('signatures.graphometric.noPressure');
    expect(bodyText).toContain('signatures.graphometric.tooShort');

    handles.clear();
    expect(handles.points()).toEqual([]);
  });

  it('requires identity document fields for FEA and FEQ levels', async () => {
    const { fixture, handles } = await createFixture({ requiredLevel: 'FEA' });
    const canvas = findCanvas();
    mockCanvasElement(canvas);

    expect(handles.needsIdentity()).toBe(true);
    expect(handles.identity()).toEqual({
      id_document_number: '',
      fiscal_code: '',
    });

    drawCompleteSignature(handles);
    handles.consentTerms.set(true);
    handles.consentLegal.set(true);
    fixture.detectChanges();

    // Missing idType and idNumber
    expect(handles.canSubmit()).toBe(false);

    handles.idType.set('passport');
    expect(handles.canSubmit()).toBe(false);

    handles.idNumber.set('AB123456');
    handles.fiscalCode.set('RSSMRA80A01H501U');
    fixture.detectChanges();

    expect(handles.identity()).toEqual({
      id_document_type: 'passport',
      id_document_number: 'AB123456',
      fiscal_code: 'RSSMRA80A01H501U',
    });
    expect(handles.canSubmit()).toBe(true);
  });

  it('submits FES signature without identity, shows toast, resets state, and emits signed & closed', async () => {
    const { fixture, handles } = await createFixture({ requiredLevel: 'FES' });
    const canvas = findCanvas();
    const ctx = mockCanvasElement(canvas, { toDataUrlResult: 'data:image/png;base64,SIG' });

    const closedSpy = vi.fn();
    const signedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);
    fixture.componentInstance.signed.subscribe(signedSpy);

    drawCompleteSignature(handles, 'pen', 0.8);
    handles.consentTerms.set(true);
    handles.consentLegal.set(true);
    fixture.detectChanges();

    expect(handles.canSubmit()).toBe(true);

    await handles.submit();

    expect(api.signGraphometric).toHaveBeenCalledOnce();
    const [envId, recId, payload] = api.signGraphometric.mock.calls[0] as [
      string,
      string,
      EsigGraphometricPayload,
    ];
    expect(envId).toBe('env-1');
    expect(recId).toBe('rec-1');
    expect(payload.canvas).toEqual({ width: 640, height: 240 });
    expect(payload.device).toEqual({ name: 'pen', pressure_supported: true });
    expect(payload.image).toBe('data:image/png;base64,SIG');
    expect(payload.consent_terms).toBe(true);
    expect(payload.consent_legal).toBe(true);
    expect(payload.identity).toBeUndefined();

    expect(toast.success).toHaveBeenCalledWith('signatures.graphometric.saved');
    expect(ctx?.clearRect).toHaveBeenCalledWith(0, 0, 640, 240);
    expect(handles.points()).toEqual([]);
    expect(handles.consentTerms()).toBe(false);
    expect(handles.consentLegal()).toBe(false);
    expect(handles.submitting()).toBe(false);
    expect(closedSpy).toHaveBeenCalledOnce();
    expect(signedSpy).toHaveBeenCalledOnce();
  });

  it('submits FEQ signature with identity and handles toDataURL throwing an error', async () => {
    const { fixture, handles } = await createFixture({ requiredLevel: 'FEQ' });
    const canvas = findCanvas();
    mockCanvasElement(canvas, {
      toDataUrlResult: () => {
        throw new Error('tainted canvas');
      },
    });

    drawCompleteSignature(handles, 'pen', 0.7);
    handles.consentTerms.set(true);
    handles.consentLegal.set(true);
    handles.idType.set('identity_card');
    handles.idNumber.set(' CA999 ');
    handles.fiscalCode.set(' rssmr ');
    fixture.detectChanges();

    await handles.submit();

    expect(api.signGraphometric).toHaveBeenCalledOnce();
    const payload = api.signGraphometric.mock.calls[0][2] as EsigGraphometricPayload;
    expect(payload.image).toBeUndefined();
    expect(payload.identity).toEqual({
      id_document_type: 'identity_card',
      id_document_number: 'CA999',
      fiscal_code: 'RSSMR',
    });
  });

  it('does not submit when envelopeId is null or form is incomplete', async () => {
    const { handles } = await createFixture({ envelopeId: null });
    const canvas = findCanvas();
    mockCanvasElement(canvas);

    drawCompleteSignature(handles);
    handles.consentTerms.set(true);
    handles.consentLegal.set(true);

    await handles.submit();
    expect(api.signGraphometric).not.toHaveBeenCalled();

    const { handles: incompleteHandles } = await createFixture({ envelopeId: 'env-1' });
    await incompleteHandles.submit();
    expect(api.signGraphometric).not.toHaveBeenCalled();
  });

  it('sets translated error key and displays alert when submit fails', async () => {
    api.signGraphometric.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'graphometric_rejected' },
          }),
      ),
    );

    const { fixture, handles } = await createFixture();
    const canvas = findCanvas();
    mockCanvasElement(canvas);

    const closedSpy = vi.fn();
    const signedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);
    fixture.componentInstance.signed.subscribe(signedSpy);

    drawCompleteSignature(handles);
    handles.consentTerms.set(true);
    handles.consentLegal.set(true);

    await handles.submit();
    fixture.detectChanges();

    expect(handles.error()).toBe('signatures.error.graphometric_rejected');
    expect(handles.submitting()).toBe(false);
    expect(closedSpy).not.toHaveBeenCalled();
    expect(signedSpy).not.toHaveBeenCalled();
    expect(document.body.textContent ?? '').toContain('signatures.error.graphometric_rejected');
  });

  it('resets error and identity fields on close', async () => {
    const { fixture, handles } = await createFixture({ requiredLevel: 'FEA' });
    const canvas = findCanvas();
    mockCanvasElement(canvas);

    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);

    handles.error.set('signatures.error.generic');
    handles.consentTerms.set(true);
    handles.consentLegal.set(true);
    handles.idType.set('driving_licence');
    handles.idNumber.set('DL123');
    handles.fiscalCode.set('FC123');

    handles.close();

    expect(handles.error()).toBeNull();
    expect(handles.consentTerms()).toBe(false);
    expect(handles.consentLegal()).toBe(false);
    expect(handles.idType()).toBeNull();
    expect(handles.idNumber()).toBe('');
    expect(handles.fiscalCode()).toBe('');
    expect(closedSpy).toHaveBeenCalledOnce();
  });
});
