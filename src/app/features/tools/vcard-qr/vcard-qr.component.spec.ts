import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import { ToolQrApiService } from '@core/api/tool-qr-api.service';
import { PdfPreviewRenderer } from '../../../shared/components/pdf-preview/pdf-preview-renderer.service';
import { toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { TOOL_CALCULATION_DELAY_MS } from '../tool-calculation';
import { VcardQrComponent } from './vcard-qr.component';

const answer = {
  vcard: 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Anna Rossi\r\nEND:VCARD',
  file_name: 'anna-rossi',
  printable: true,
  issues: [] as string[],
};

describe('VcardQrComponent', () => {
  let fixture: ComponentFixture<VcardQrComponent>;
  let component: VcardQrComponent;
  let api: { vcard: ReturnType<typeof vi.fn>; vcardPdf: ReturnType<typeof vi.fn> };
  let downloads: string[];

  const rest = async () => {
    for (let step = 0; step < 2; step++) {
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(TOOL_CALCULATION_DELAY_MS);
    }
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    api = {
      vcard: vi.fn(() => of({ data: answer })),
      vcardPdf: vi.fn(() => of(new Blob(['%PDF']))),
    };
    downloads = [];
    URL.createObjectURL = vi.fn(() => 'blob:card');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    TestBed.overrideProvider(PdfPreviewRenderer, {
      useValue: {
        open: () => Promise.resolve(1),
        render: () => Promise.resolve(),
        close: () => undefined,
      },
    });
    await TestBed.configureTestingModule({
      imports: [VcardQrComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToolQrApiService, useValue: api },
        { provide: ToolDraftsApiService, useValue: toolDraftsApiMock() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(VcardQrComponent);
    component = fixture.componentInstance;
    await rest();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('asks for nothing without a name or a company', async () => {
    component['patch']({ phone: '+41 91 000 00 00' });
    await rest();

    expect(api.vcard).not.toHaveBeenCalled();
    expect(api.vcardPdf).not.toHaveBeenCalled();
  });

  it('builds the card and previews it', async () => {
    component['patchField']('firstName', 'Anna');
    component['patchField']('lastName', 'Rossi');
    await rest();

    expect(api.vcard).toHaveBeenLastCalledWith(
      expect.objectContaining({ first_name: 'Anna', last_name: 'Rossi', country: 'CH' }),
    );
    expect(api.vcard.mock.lastCall?.[0].country_name).not.toBe('');
    expect(api.vcardPdf).toHaveBeenLastCalledWith(
      expect.objectContaining({ format: 'sheet', include_qr: true, logo: null }),
    );
    expect(fixture.nativeElement.querySelector('[data-testid="vcard-qr"] svg')).not.toBeNull();

    component['patch']({ format: 'card' });
    await rest();

    expect(api.vcard).toHaveBeenCalledTimes(1);
    expect(api.vcardPdf).toHaveBeenLastCalledWith(expect.objectContaining({ format: 'card' }));
  });

  it('keeps the contact downloads when the card cannot be printed', async () => {
    api.vcard.mockReturnValue(of({ data: { ...answer, printable: false } }));
    component['patch']({ company: 'Test SA' });
    await rest();

    expect(component['unprintable']()).toBe(true);
    expect(component['exportFormats']()).toEqual(['png', 'svg', 'vcf']);
    expect(api.vcardPdf).not.toHaveBeenCalled();
  });

  it('lists what is wrong', async () => {
    api.vcard.mockReturnValue(of({ data: { ...answer, vcard: null, issues: ['email_invalid'] } }));
    component['patch']({ company: 'Test SA', email: 'x' });
    await rest();

    expect(component['issueKeys']()).toEqual(['TOOLS.VCARD.ISSUE_EMAIL_INVALID']);
    await component['exportAs']('vcf');
    expect(downloads).toEqual([]);
  });

  it('downloads the contact, the code and the cards', async () => {
    component['patch']({ company: 'Test SA' });
    await rest();

    await component['exportAs']('vcf');
    await component['exportAs']('svg');
    await component['exportAs']('pdf');

    expect(downloads).toEqual(['anna-rossi.vcf', 'anna-rossi.svg', 'anna-rossi.pdf']);

    api.vcardPdf.mockReturnValue(throwError(() => new Error('down')));
    await component['exportAs']('pdf');
    expect(component['exportFailed']()).toBe(true);
    expect(component['exporting']()).toBeNull();

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await component['exportAs']('png');
    expect(component['exportFailed']()).toBe(true);
  });

  it('refills from a draft and keeps the company for the next card', async () => {
    component['restore']({ firstName: 'Anna', company: 'Test SA', format: 'x', logo: 'x' });
    expect(component['state']()).toEqual(
      expect.objectContaining({ firstName: 'Anna', format: 'sheet', logo: '' }),
    );

    await component['startNew']({ close: () => Promise.resolve() } as never);

    expect(component['state']()).toEqual(
      expect.objectContaining({ firstName: '', company: 'Test SA' }),
    );
  });

  it('reports a logo it cannot read', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.reject(new Error('no picture'))),
    );

    await component['chooseLogo']([new File([], 'a.png')]);

    expect(component['logoFailed']()).toBe(true);
  });
});
