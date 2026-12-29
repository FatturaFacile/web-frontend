import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClientApiService } from '@core/api/client-api.service';
import type { DocumentParty } from '@core/models/tool-documents.model';
import { ToolContactPickerComponent } from './contact-picker.component';
import { documentLanguage, emptyDocumentParty } from './document-fields';
import { ToolLogoFieldComponent } from './logo-field.component';
import { ToolPartyFieldsComponent } from './party-fields.component';

const contact = {
  id: 'c1',
  company_name: 'Acme SA',
  country: 'CH',
  address: { street: 'Main', postal_code: '6900', city: 'Lugano', country: 'ch' },
};

describe('document parts', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('follows the interface while no document language is chosen', () => {
    expect(documentLanguage('', 'de-CH')).toBe('de');
    expect(documentLanguage('fr', 'de-CH')).toBe('fr');
    expect(documentLanguage('', 'es-ES')).toBe('en');
  });

  it('reports a change of a party field', () => {
    const fixture = TestBed.createComponent(ToolPartyFieldsComponent);
    fixture.componentRef.setInput('party', emptyDocumentParty());
    fixture.componentRef.setInput('prefix', 'test');
    fixture.detectChanges();
    const changes: DocumentParty[] = [];
    fixture.componentInstance.partyChange.subscribe((party) => changes.push(party));

    fixture.componentInstance['change']('name', 'Anna');

    expect(changes).toEqual([{ ...emptyDocumentParty(), name: 'Anna' }]);
  });

  it('fills a party from a contact, reading its addresses when the list has none', async () => {
    vi.useFakeTimers();
    const api = {
      list: vi.fn(() =>
        of({ data: [contact, { id: 'c2', company_name: 'Beta AG', country: 'CH' }] }),
      ),
      addresses: vi.fn(() =>
        of({ data: [{ type: 'billing', street: 'Side', city: 'Bern', postal_code: '3000' }] }),
      ),
    };
    TestBed.configureTestingModule({ providers: [{ provide: ClientApiService, useValue: api }] });
    const fixture = TestBed.createComponent(ToolContactPickerComponent);
    const component = fixture.componentInstance;
    const picked: DocumentParty[] = [];
    component.picked.subscribe((party) => picked.push(party));

    component['opened'](true);
    await vi.advanceTimersByTimeAsync(400);
    component['pick']('c1');
    component['pick']('c2');
    component['pick'](null);

    expect(picked.map((party) => party.town)).toEqual(['Lugano', 'Bern']);
    expect(picked[0].country).toBe('CH');
  });

  it('finds nothing without access to the contacts', async () => {
    vi.useFakeTimers();
    const api = { list: vi.fn(() => throwError(() => new Error('forbidden'))) };
    TestBed.configureTestingModule({ providers: [{ provide: ClientApiService, useValue: api }] });
    const fixture = TestBed.createComponent(ToolContactPickerComponent);

    fixture.componentInstance['search']('a');
    await vi.advanceTimersByTimeAsync(400);

    expect(fixture.componentInstance['contacts']()).toEqual([]);
  });

  it('keeps a readable logo and reports an unreadable one', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.resolve({ width: 10, height: 10, close: vi.fn() })),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/jpeg;base64,AA==',
    );
    const fixture = TestBed.createComponent(ToolLogoFieldComponent);
    fixture.componentRef.setInput('logo', '');
    const changes: string[] = [];
    fixture.componentInstance.logoChange.subscribe((logo) => changes.push(logo));

    await fixture.componentInstance['choose']([new File([''], 'logo.png')]);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.reject(new Error('no picture'))),
    );
    await fixture.componentInstance['choose']([new File([''], 'broken.png')]);
    fixture.detectChanges();

    expect(changes).toEqual(['data:image/jpeg;base64,AA==']);
    expect(fixture.componentInstance['failed']()).toBe(true);
    vi.unstubAllGlobals();
  });
});
