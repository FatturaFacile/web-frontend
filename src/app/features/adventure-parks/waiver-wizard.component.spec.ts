import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdventureParksApiService, I18nService } from '@core';
import { publicWaiver, refusal, translateSpy, wrap } from './adventure-parks.testing';
import { WaiverWizardComponent } from './waiver-wizard.component';

interface WizardInternals {
  signer: { patchValue(value: object): void };
  minors: { at(index: number): { patchValue(value: object): void } };
  signature: { set(value: string | null): void };
  step: () => number;
}

describe('WaiverWizardComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let i18n: ReturnType<typeof translateSpy>;

  beforeEach(() => {
    vi.clearAllMocks();
    i18n = translateSpy();
    api = {
      getPublicWaiver: vi.fn(() => of(wrap(publicWaiver()))),
      signWaiver: vi.fn(() =>
        of(wrap({ signed: true, qr_payload: 'QR-PAYLOAD', participants: [] })),
      ),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AdventureParksApiService, useValue: api },
        { provide: I18nService, useValue: i18n },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ token: 'tok' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(WaiverWizardComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const internals = (fixture: Awaited<ReturnType<typeof render>>) =>
    fixture.componentInstance as unknown as WizardInternals;
  const find = (fixture: Awaited<ReturnType<typeof render>>, name: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(
      `[data-test="${name}"]`,
    ) as HTMLElement | null;

  const fillParticipants = async (fixture: Awaited<ReturnType<typeof render>>) => {
    internals(fixture).signer.patchValue({
      full_name: 'Anna Rossi',
      fiscal_code: 'RSSNNA80A41H501Z',
      phone: '+39 333 1234567',
      email: 'anna@example.test',
      height_cm: 170,
      weight_kg: 62,
    });
    internals(fixture).minors.at(0).patchValue({
      full_name: 'Luca Rossi',
      birth_date: '2016-04-12',
      height_cm: 125,
      weight_kg: 28,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('loads the waiver of the token in the language of the visitor and starts at the participants', async () => {
    const fixture = await render();

    expect(api['getPublicWaiver']).toHaveBeenCalledWith('tok', 'en');
    expect(find(fixture, 'step-participants')).not.toBeNull();
    expect(find(fixture, 'steps')).not.toBeNull();
    // The headcount of the ticket is 2: the signer plus one minor.
    expect(find(fixture, 'minor-0')).not.toBeNull();
    expect(find(fixture, 'minor-1')).toBeNull();
  });

  it('recommends a size for the signer and the minor from the size table', async () => {
    const fixture = await render();
    await fillParticipants(fixture);

    expect(find(fixture, 'signer-size')?.textContent).toContain('adventureParks.size.ADULT');
    expect(find(fixture, 'minor-size-0')?.textContent).toContain('adventureParks.size.JUNIOR');
  });

  it('walks the steps: rules need the acceptance, the signature needs ink, then shows the QR code', async () => {
    const fixture = await render();
    expect((find(fixture, 'next') as HTMLButtonElement).disabled).toBe(true);
    await fillParticipants(fixture);
    expect((find(fixture, 'next') as HTMLButtonElement).disabled).toBe(false);

    find(fixture, 'next')?.click();
    fixture.detectChanges();
    expect(find(fixture, 'step-rules')).not.toBeNull();
    expect(find(fixture, 'rules')?.textContent).toContain('Always stay clipped in.');
    expect((find(fixture, 'next') as HTMLButtonElement).disabled).toBe(true);

    (find(fixture, 'accept')?.querySelector('input') as HTMLInputElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    find(fixture, 'next')?.click();
    fixture.detectChanges();
    expect(find(fixture, 'step-signature')).not.toBeNull();
    expect((find(fixture, 'sign') as HTMLButtonElement).disabled).toBe(true);

    internals(fixture).signature.set('data:image/png;base64,AAAA');
    fixture.detectChanges();
    find(fixture, 'sign')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api['signWaiver']).toHaveBeenCalledTimes(1);
    const [token, payload] = api['signWaiver'].mock.calls[0];
    expect(token).toBe('tok');
    expect(payload.signature_data).toBe('data:image/png;base64,AAAA');
    expect(payload.accepted_rules).toBe(true);
    expect(payload.locale).toBe('en');
    expect(payload.signer).toMatchObject({
      full_name: 'Anna Rossi',
      height_cm: 170,
      weight_kg: 62,
    });
    expect(payload.minors).toEqual([
      { full_name: 'Luca Rossi', birth_date: '2016-04-12', height_cm: 125, weight_kg: 28 },
    ]);
    expect(find(fixture, 'step-confirmation')).not.toBeNull();
    expect(find(fixture, 'qr')).not.toBeNull();
  });

  it('shows the translated refusal of a head count that does not match', async () => {
    api['signWaiver'].mockReturnValue(throwError(() => refusal('headcount_mismatch')));
    const fixture = await render();
    await fillParticipants(fixture);
    internals(fixture).signature.set('data:image/png;base64,AAAA');
    (fixture.componentInstance as unknown as { step: { set(v: number): void } }).step.set(2);
    (fixture.componentInstance as unknown as { accepted: { set(v: boolean): void } }).accepted.set(
      true,
    );
    fixture.detectChanges();

    find(fixture, 'sign')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(find(fixture, 'sign-error')?.textContent).toContain(
      'adventureParks.error.headcount_mismatch',
    );
    expect(find(fixture, 'step-confirmation')).toBeNull();
  });

  it('reloads the waiver with the chosen locale when the visitor switches language', async () => {
    const fixture = await render();

    (fixture.componentInstance as unknown as { setLanguage(l: string): void }).setLanguage('de');

    expect(i18n.setLanguage).toHaveBeenCalledWith('de');
    expect(api['getPublicWaiver']).toHaveBeenLastCalledWith('tok', 'de');
  });

  it('jumps to the QR code of a ticket whose waiver is already signed', async () => {
    api['getPublicWaiver'].mockReturnValue(of(wrap(publicWaiver({ signed: true }))));
    const fixture = await render();

    expect(find(fixture, 'step-confirmation')).not.toBeNull();
    expect(find(fixture, 'qr')).not.toBeNull();
  });

  it('shows the invalid link message when the token is unknown', async () => {
    api['getPublicWaiver'].mockReturnValue(throwError(() => refusal('ticket_not_found')));
    const fixture = await render();

    expect(find(fixture, 'load-error')).not.toBeNull();
    expect(find(fixture, 'step-participants')).toBeNull();
  });
});
