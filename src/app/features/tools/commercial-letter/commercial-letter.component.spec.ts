import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientApiService } from '@core/api/client-api.service';
import { ToolDocumentsApiService } from '@core/api/tool-documents-api.service';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import type { LetterCatalog } from '@core/models/tool-documents.model';
import { PdfPreviewRenderer } from '../../../shared/components/pdf-preview/pdf-preview-renderer.service';
import { toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { TOOL_CALCULATION_DELAY_MS } from '../tool-calculation';
import { CommercialLetterComponent } from './commercial-letter.component';

const catalog = (prefix: string): LetterCatalog => ({
  salutation: `${prefix} hello`,
  closing: `${prefix} bye`,
  templates: [
    {
      id: 'resignation',
      subject: `${prefix} subject`,
      body: `${prefix} body [date]`,
      salutation: `${prefix} hello`,
      closing: `${prefix} bye`,
    },
  ],
});

const sender = {
  name: 'Test SA',
  street: '',
  house_number: '',
  postal_code: '6900',
  town: 'Lugano',
  country: 'CH',
  vat_number: '',
  iban: '',
};

describe('CommercialLetterComponent', () => {
  let fixture: ComponentFixture<CommercialLetterComponent>;
  let component: CommercialLetterComponent;
  let api: Record<'sender' | 'letterCatalog' | 'letter' | 'letterPdf', ReturnType<typeof vi.fn>>;
  let downloads: string[];

  const rest = async () => {
    for (let step = 0; step < 3; step++) {
      fixture.detectChanges();
      TestBed.tick();
      await vi.advanceTimersByTimeAsync(TOOL_CALCULATION_DELAY_MS);
    }
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    api = {
      sender: vi.fn(() => of({ data: sender })),
      letterCatalog: vi.fn((language: string) => of({ data: catalog(language) })),
      letter: vi.fn(() => of({ data: { issues: [], file_name: 'letter.pdf' } })),
      letterPdf: vi.fn(() => of(new Blob(['%PDF']))),
    };
    downloads = [];
    URL.createObjectURL = vi.fn(() => 'blob:letter');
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
      imports: [CommercialLetterComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToolDocumentsApiService, useValue: api },
        { provide: ToolDraftsApiService, useValue: toolDraftsApiMock() },
        {
          provide: ClientApiService,
          useValue: { list: () => of({ data: [] }), addresses: () => of({ data: [] }) },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CommercialLetterComponent);
    component = fixture.componentInstance;
    await rest();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts with the company, its town and the default formulas', () => {
    const state = component['state']();

    expect(state.sender.name).toBe('Test SA');
    expect(state.place).toBe('Lugano');
    expect(state.salutation).toMatch(/ hello$/);
    expect(state.closing).toMatch(/ bye$/);
    expect(api.letter).not.toHaveBeenCalled();
  });

  it('fills a template, points at its placeholders and translates it', async () => {
    component['template'].set('resignation');
    await component['applyTemplate']();
    await rest();

    expect(component['state']().body).toContain('[date]');
    expect(component['placeholdersLeft']()).toBe(true);
    expect(component['ownText']()).toBe(false);

    const other = component['language']() === 'de' ? 'fr' : 'de';
    component['setLanguage'](other);
    await rest();

    expect(component['state']().subject).toBe(`${other} subject`);
    expect(component['state']().salutation).toBe(`${other} hello`);
  });

  it('checks, previews and downloads a letter', async () => {
    component['patch']({ subject: 'Offer' });
    await rest();

    expect(api.letterPdf).toHaveBeenCalled();
    component['exportPdf']();
    await rest();

    expect(downloads).toEqual(['letter.pdf']);
  });

  it('lists what is missing and reports a failed download', async () => {
    api.letter.mockReturnValue(
      of({ data: { issues: ['recipient_incomplete'], file_name: 'letter.pdf' } }),
    );
    component['patch']({ subject: 'Offer' });
    await rest();

    expect(component['issueKeys']()).toEqual(['TOOLS.LETTER.ISSUE_RECIPIENT_INCOMPLETE']);
    component['exportPdf']();
    expect(downloads).toEqual([]);

    api.letter.mockReturnValue(of({ data: { issues: [], file_name: 'letter.pdf' } }));
    api.letterPdf.mockReturnValue(throwError(() => new Error('offline')));
    component['patch']({ subject: 'Offer again' });
    await rest();
    component['exportPdf']();
    await rest();

    expect(component['exportFailed']()).toBe(true);
  });

  it('keeps the sender for the next letter and restores a draft', async () => {
    component['patch']({ subject: 'Offer', body: 'Mine', signature: 'Mario' });

    await component['startNew']();

    expect(component['state']().subject).toBe('');
    expect(component['state']().signature).toBe('Mario');
    expect(component['state']().sender.name).toBe('Test SA');

    component['restore']({ subject: 'Saved', window: 'left' });

    expect(component['state']().subject).toBe('Saved');
    expect(component['state']().window).toBe('left');
  });
});
