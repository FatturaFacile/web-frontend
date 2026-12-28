import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import { ToolQrApiService } from '@core/api/tool-qr-api.service';
import { toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { TOOL_CALCULATION_DELAY_MS } from '../tool-calculation';
import { QrGeneratorComponent } from './qr-generator.component';

describe('QrGeneratorComponent', () => {
  let fixture: ComponentFixture<QrGeneratorComponent>;
  let component: QrGeneratorComponent;
  let api: { qrContent: ReturnType<typeof vi.fn> };

  const rest = async () => {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TOOL_CALCULATION_DELAY_MS);
    fixture.detectChanges();
  };

  const element = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    vi.useFakeTimers();
    api = {
      qrContent: vi.fn(() => of({ data: { payload: 'https://example.ch', issues: [] } })),
    };
    await TestBed.configureTestingModule({
      imports: [QrGeneratorComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToolQrApiService, useValue: api },
        { provide: ToolDraftsApiService, useValue: toolDraftsApiMock() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(QrGeneratorComponent);
    component = fixture.componentInstance;
    await rest();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('asks for nothing until the main field is filled', async () => {
    expect(api.qrContent).not.toHaveBeenCalled();
    expect(element().querySelector('[data-testid="qr-preview"]')).toBeNull();

    component['patch']({ webAddress: 'example.ch' });
    await rest();

    expect(api.qrContent).toHaveBeenCalledWith({ kind: 'url', web_address: 'example.ch' });
    expect(element().querySelector('[data-testid="qr-preview"] svg')).not.toBeNull();
    expect(component['stale']()).toBe(false);
  });

  it('does not ask again when only the appearance changes', async () => {
    component['patch']({ webAddress: 'example.ch' });
    await rest();

    component['patch']({ foreground: '#112233', size: 512 });
    await rest();

    expect(api.qrContent).toHaveBeenCalledTimes(1);
  });

  it('sends only the fields of the chosen content', async () => {
    const sent = async (change: Parameters<QrGeneratorComponent['patch']>[0]) => {
      component['patch'](change);
      await rest();
      return api.qrContent.mock.lastCall?.[0];
    };

    expect(await sent({ kind: 'text', text: 'Hello' })).toEqual({ kind: 'text', text: 'Hello' });
    expect(await sent({ kind: 'wifi', ssid: 'Office', password: 'secret' })).toEqual({
      kind: 'wifi',
      ssid: 'Office',
      security: 'WPA',
      password: 'secret',
      hidden: false,
    });
    expect(await sent({ security: 'nopass' })).toEqual(expect.objectContaining({ password: '' }));
    expect(await sent({ kind: 'email', recipient: 'a@example.ch', subject: 'Hi' })).toEqual({
      kind: 'email',
      recipient: 'a@example.ch',
      subject: 'Hi',
      text: 'Hello',
    });
    expect(await sent({ kind: 'phone', phone: '+41 91 000 00 00' })).toEqual({
      kind: 'phone',
      phone: '+41 91 000 00 00',
    });
    expect(await sent({ kind: 'sms' })).toEqual({
      kind: 'sms',
      phone: '+41 91 000 00 00',
      text: 'Hello',
    });
    expect(await sent({ kind: 'epc', name: 'Test SA', iban: 'DE89', amount: '12.50' })).toEqual({
      kind: 'epc',
      name: 'Test SA',
      iban: 'DE89',
      bic: '',
      amount: 12.5,
      remittance: '',
    });
  });

  it('holds back a transfer with an unreadable amount', async () => {
    component['patch']({ kind: 'epc', name: 'Test SA', amount: 'abc' });
    await rest();

    expect(component['invalidAmount']()).toBe(true);
    expect(api.qrContent).not.toHaveBeenCalled();
  });

  it('lists what is wrong and reports a failed calculation', async () => {
    api.qrContent.mockReturnValue(
      of({ data: { payload: null, issues: ['empty', 'iban_invalid'] } }),
    );
    component['patch']({ kind: 'epc', name: 'Test SA' });
    await rest();

    expect(component['issueKeys']()).toEqual(['TOOLS.QR_GENERATOR.ISSUE_IBAN_INVALID']);
    expect(element().querySelector('.issues')).not.toBeNull();

    api.qrContent.mockReturnValue(throwError(() => new Error('down')));
    component['patch']({ name: 'Other SA' });
    await rest();

    expect(component['calculation'].error()).toBe('TOOLS.CALCULATION.ERROR');
  });

  it('raises the error correction for a logo, but not for a transfer', () => {
    component['patch']({ errorCorrection: 'L', logo: 'data:image/png;base64,AA==' });
    expect(component['level']()).toBe('H');
    expect(component['options']().logo).toBe('data:image/png;base64,AA==');

    component['patch']({ kind: 'epc' });
    expect(component['level']()).toBe('M');
    expect(component['options']().logo).toBeNull();
  });

  it('warns about colours that readers cannot cope with', () => {
    expect(component['warningKey']()).toBeNull();

    component['patch']({ foreground: '#eeeeee' });
    expect(component['warningKey']()).toBe('TOOLS.QR_GENERATOR.CONTRAST_LOW');

    component['patch']({ foreground: '#ffffff', background: '#000000' });
    expect(component['warningKey']()).toBe('TOOLS.QR_GENERATOR.INVERTED');
  });

  it('keeps the network password out of drafts and with its own network through a restore', () => {
    component['patch']({ ssid: 'Office', password: 'secret' });
    expect(component['draftValue']().password).toBe('');

    component['restore']({
      kind: 'wifi',
      ssid: 'Office',
      foreground: 'red',
      logo: 'https://example.ch/a.png',
    });

    expect(component['state']()).toEqual(
      expect.objectContaining({
        kind: 'wifi',
        password: 'secret',
        foreground: '#000000',
        logo: '',
      }),
    );

    component['restore']({ kind: 'wifi', ssid: 'Guest' });

    expect(component['state']().password).toBe('');
  });

  it('starts anew with the same appearance', async () => {
    component['patch']({ webAddress: 'example.ch', foreground: '#112233' });

    await component['startNew']({ close: () => Promise.resolve() } as never);

    expect(component['state']().webAddress).toBe('');
    expect(component['state']().foreground).toBe('#112233');
  });

  it('reads a picked logo and reports one it cannot read', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.reject(new Error('no picture'))),
    );

    await component['chooseLogo']([new File([], 'a.png')]);

    expect(component['logoFailed']()).toBe(true);
    expect(component['state']().logo).toBe('');
  });

  it('exports the current code as SVG and reports a PNG that cannot be drawn', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    URL.createObjectURL = vi.fn(() => 'blob:qr');
    URL.revokeObjectURL = vi.fn();
    await component['exportAs']('svg');
    expect(click).not.toHaveBeenCalled();

    component['patch']({ webAddress: 'example.ch' });
    await rest();
    await component['exportAs']('svg');
    expect(click).toHaveBeenCalled();

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await component['exportAs']('png');
    expect(component['exportFailed']()).toBe(true);
    await component['copyImage']();
    expect(component['exportFailed']()).toBe(true);
  });
});
