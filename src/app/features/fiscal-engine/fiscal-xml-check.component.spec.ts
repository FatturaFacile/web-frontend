import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FiscalEngineApiService, TranslateService } from '@core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FiscalXmlCheckComponent } from './fiscal-xml-check.component';

describe('FiscalXmlCheckComponent', () => {
  let api: {
    listXmlSchemas: ReturnType<typeof vi.fn>;
    preflightXml: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    api = {
      listXmlSchemas: vi.fn(() =>
        of({ success: true, message: 'ok', data: [{ schema: 'fatturapa', version: '1.2' }] }),
      ),
      preflightXml: vi.fn(() =>
        of({
          success: true,
          message: 'ok',
          data: { schema: 'fatturapa', version: '1.2', checked: true, valid: true, errors: [] },
        }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [FiscalXmlCheckComponent],
      providers: [
        provideRouter([]),
        { provide: FiscalEngineApiService, useValue: api },
        {
          provide: TranslateService,
          useValue: { instant: (key: string) => key, translate: (key: string) => key },
        },
      ],
    }).compileComponents();
  });

  it('loads available schemas on init and validates XML payloads', async () => {
    const fixture = TestBed.createComponent(FiscalXmlCheckComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(api.listXmlSchemas).toHaveBeenCalledTimes(1);

    (component as unknown as { xmlContent: { set: (v: string) => void } }).xmlContent.set(
      '<FatturaElettronica/>',
    );
    (component as unknown as { selectedSchema: { set: (v: string) => void } }).selectedSchema.set(
      'fatturapa',
    );
    component.validateXml();

    expect(api.preflightXml).toHaveBeenCalledWith({
      xml: '<FatturaElettronica/>',
      schema: 'fatturapa',
    });

    component.clear();
  });
});
