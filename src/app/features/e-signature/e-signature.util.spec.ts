import { HttpErrorResponse } from '@angular/common/http';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EsigGraphometricStroke,
  EsigLookups,
  EsigProviderConfig,
  EsigSignatureBox,
  EsigTemplate,
} from '@core';
import {
  authMethodsFor,
  awaitsGraphometric,
  boxAt,
  canSubmitGraphometric,
  certificateCurrentlyValid,
  clampZoom,
  eligibleConfigs,
  ESIG_CREDENTIAL_FIELDS,
  graphometricIdentityMissing,
  graphometricPayloadOf,
  isGraphometricComplete,
  isValidBox,
  jurisdictionParts,
  levelsOf,
  MIN_GRAPHOMETRIC_POINTS,
  nextUnplacedSigner,
  normalizeBox,
  placeBoxAt,
  pointToFraction,
  resizeBoxByDelta,
  SIGNER_COLORS,
  signerColor,
  strokePointOf,
  validatorFileProblem,
  validatorVerdict,
  daysLeft,
  defaultAuthMethod,
  DraftRecipient,
  DEFAULT_BOX_HEIGHT,
  DEFAULT_BOX_WIDTH,
  DEFAULT_PROVIDER_FORM,
  downloadName,
  emptyRecipient,
  errorKey,
  failureOf,
  isE164,
  isEmail,
  isProviderFormValid,
  isTemplateFormValid,
  levelRank,
  maxLevel,
  moveBox,
  providerFormOf,
  providerPayloadOf,
  recipientProblems,
  resizeBox,
  sha256Hex,
  signersProgress,
  templateFormOf,
  templatePayloadOf,
  toRecipientPayload,
} from './e-signature.util';

const draft = (patch: Partial<DraftRecipient> = {}): DraftRecipient => ({
  ...emptyRecipient(1, 'FES'),
  full_name: 'Anna Rossi',
  email: 'anna@example.com',
  ...patch,
});

describe('e-signature util', () => {
  describe('errors', () => {
    it('keys an error by the code of the problem and falls back to the generic text', () => {
      expect(errorKey('level_below_policy')).toBe('signatures.error.level_below_policy');
      expect(errorKey(null)).toBe('signatures.error.generic');
      expect(errorKey('')).toBe('signatures.error.generic');
    });

    it('reads the code and the field errors of a failed call', async () => {
      const outcome = await failureOf(
        new HttpErrorResponse({
          status: 422,
          error: { code: 'no_signer', errors: { recipients: ['Required.'] } },
        }),
      );

      expect(outcome).toEqual({
        ok: false,
        errorKey: 'signatures.error.no_signer',
        detail: 'Required.',
        errors: { recipients: ['Required.'] },
      });
    });

    it('reads the problem of a failed download, which arrives as a blob', async () => {
      const blob = new Blob([JSON.stringify({ code: 'document_not_found' })], {
        type: 'application/json',
      });
      const outcome = await failureOf(new HttpErrorResponse({ status: 404, error: blob }));

      expect(outcome.errorKey).toBe('signatures.error.document_not_found');
    });

    it('answers the generic error for anything that is not an HTTP failure', async () => {
      expect((await failureOf(new Error('boom'))).errorKey).toBe('signatures.error.generic');
    });
  });

  describe('levels', () => {
    it('ranks FES below FEA below FEQ', () => {
      expect(levelRank('FES')).toBeLessThan(levelRank('FEA'));
      expect(levelRank('FEA')).toBeLessThan(levelRank('FEQ'));
      expect(maxLevel('FES', 'FEQ')).toBe('FEQ');
      expect(maxLevel('FEA', 'FES')).toBe('FEA');
    });

    it('asks for an SMS code from the advanced tier on', () => {
      expect(defaultAuthMethod('FES')).toBe('email_link');
      expect(defaultAuthMethod('FEA')).toBe('sms_otp');
      expect(defaultAuthMethod('FEQ')).toBe('sms_otp');
    });

    it('offers the identity checks each provider supports', () => {
      expect(authMethodsFor('native', 'FES')).toEqual([
        'email_link',
        'sms_otp',
        'graphometric_tablet',
      ]);
      expect(authMethodsFor('native', 'FEA')).toEqual(['sms_otp', 'graphometric_tablet']);
      expect(authMethodsFor('swisscom', 'FEQ')).toContain('swiss_id');
      expect(authMethodsFor('infocert', 'FEQ')).toContain('spid_cie');
      expect(authMethodsFor('swisscom', 'FES')).toEqual(['sms_otp']);
    });
  });

  describe('recipients', () => {
    it('validates phone numbers as E.164 and e-mail addresses', () => {
      expect(isE164('+41791234567')).toBe(true);
      expect(isE164('0791234567')).toBe(false);
      expect(isE164('+0123456789')).toBe(false);
      expect(isEmail('anna@example.com')).toBe(true);
      expect(isEmail('anna@')).toBe(false);
    });

    it('accepts a complete recipient list', () => {
      expect(recipientProblems([draft()], 'FES')).toEqual([]);
    });

    it('asks for at least one acting recipient, a name, a valid e-mail and no duplicates', () => {
      expect(recipientProblems([draft({ role: 'CC_RECIPIENT' })], 'FES')).toContain(
        'signatures.error.no_signer',
      );
      expect(recipientProblems([draft({ full_name: ' ' })], 'FES')).toContain(
        'signatures.wizard.problemContact',
      );
      expect(recipientProblems([draft({ email: 'nope' })], 'FES')).toContain(
        'signatures.wizard.problemContact',
      );
      expect(
        recipientProblems([draft(), draft({ email: 'ANNA@example.com', signing_order: 2 })], 'FES'),
      ).toContain('signatures.error.duplicate_recipient');
    });

    it('needs a mobile number for the SMS code and a strong method from the advanced tier', () => {
      expect(recipientProblems([draft({ auth_method: 'sms_otp', phone: '' })], 'FES')).toContain(
        'signatures.wizard.problemPhone',
      );
      expect(
        recipientProblems([draft({ auth_method: 'sms_otp', phone: '+41791234567' })], 'FEA'),
      ).toEqual([]);
      expect(recipientProblems([draft({ auth_method: 'email_link' })], 'FEA')).toContain(
        'signatures.error.strong_authentication_required',
      );
      expect(
        recipientProblems(
          [
            draft({ role: 'CC_RECIPIENT', auth_method: 'email_link' }),
            draft({ email: 'b@example.com', auth_method: 'sms_otp', phone: '+41791234567' }),
          ],
          'FEA',
        ),
      ).toEqual([]);
    });

    it('builds the payload without a box for a copy recipient and without an empty phone', () => {
      const payload = toRecipientPayload(
        draft({ role: 'CC_RECIPIENT', signature_box: boxAt(1, 0.5, 0.5), phone: ' ' }),
      );

      expect(payload.signature_box).toBeNull();
      expect(payload.phone).toBeNull();
      expect(payload.email).toBe('anna@example.com');
    });

    it('counts the signers that have signed, not the copy recipients', () => {
      const recipient = (role: string, status: string) => ({ role, status }) as never;

      expect(
        signersProgress({
          recipients: [
            recipient('SIGNER', 'signed'),
            recipient('SIGNER', 'pending'),
            recipient('CC_RECIPIENT', 'pending'),
          ],
        }),
      ).toEqual({ signed: 1, total: 2 });
    });
  });

  describe('signature boxes', () => {
    it('centres a box on the click and keeps it inside the page', () => {
      const centred = boxAt(2, 0.5, 0.5);

      expect(centred.page).toBe(2);
      expect(centred.x).toBeCloseTo(0.5 - DEFAULT_BOX_WIDTH / 2);
      expect(centred.y).toBeCloseTo(0.5 - DEFAULT_BOX_HEIGHT / 2);

      const corner = boxAt(1, 1, 1);

      expect(corner.x + corner.width).toBeLessThanOrEqual(1 + 1e-9);
      expect(corner.y + corner.height).toBeLessThanOrEqual(1 + 1e-9);
      expect(boxAt(1, 0, 0).x).toBe(0);
    });

    it('moves and resizes a box without leaving the page', () => {
      const box = boxAt(1, 0.5, 0.5);
      const moved = moveBox(box, 5, -5);

      expect(moved.x + moved.width).toBeLessThanOrEqual(1 + 1e-9);
      expect(moved.y).toBe(0);

      const resized = resizeBox(moved, 0.01, 5);

      expect(resized.width).toBe(0.05);
      expect(resized.height).toBe(1);
      expect(resized.y).toBe(0);
    });
  });

  describe('dates and files', () => {
    it('counts the days left until a date', () => {
      const now = new Date('2027-03-01T12:00:00Z');

      expect(daysLeft('2027-03-04T12:00:00Z', now)).toBe(3);
      expect(daysLeft('2027-02-27T12:00:00Z', now)).toBe(-2);
      expect(daysLeft(null, now)).toBeNull();
    });

    it('names a download after the title of the document', () => {
      expect(downloadName({ title: 'Contratto di Lavoro — 2027' }, '-signed.pdf')).toBe(
        'contratto-di-lavoro-2027-signed.pdf',
      );
      expect(downloadName({ title: '***' }, '.pdf')).toBe('document.pdf');
    });

    // jsdom exposes no `crypto.subtle` (browsers do), so the spec provides Node's Web Crypto implementation.
    beforeEach(() => {
      vi.stubGlobal('crypto', webcrypto);
    });
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('hashes a file with SHA-256 in the browser', async () => {
      expect(await sha256Hex(new Blob(['abc']))).toBe(
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      );
    });
  });

  describe('settings forms', () => {
    const config = {
      id: 'c-1',
      provider: 'infocert',
      jurisdiction: 'EU',
      name: 'InfoCert',
      is_sandbox: false,
      is_active: true,
      is_default: true,
      settings: { base_url: 'https://api.example.com' },
    } as EsigProviderConfig;

    it('never reads a stored secret back into the form', () => {
      const form = providerFormOf(config);

      expect(form.credentials).toEqual({});
      expect(form.base_url).toBe('https://api.example.com');
      expect(providerFormOf(null)).toEqual(DEFAULT_PROVIDER_FORM);
    });

    it('sends only the credentials the provider accepts and leaves the empty ones out', () => {
      const payload = providerPayloadOf({
        ...providerFormOf(config),
        credentials: { client_id: ' id-1 ', client_secret: '', api_key: 'not-for-infocert' },
      });

      expect(payload.credentials).toEqual({ client_id: ' id-1 ' });
      expect(payload.settings).toEqual({ base_url: 'https://api.example.com' });
      expect(payload.certificate_password).toBeNull();
    });

    it('needs a name and, with a certificate, its password', () => {
      expect(isProviderFormValid({ ...DEFAULT_PROVIDER_FORM, name: 'Native' })).toBe(true);
      expect(isProviderFormValid(DEFAULT_PROVIDER_FORM)).toBe(false);
      expect(
        isProviderFormValid({
          ...DEFAULT_PROVIDER_FORM,
          name: 'Native',
          certificate: new File(['x'], 'seal.p12'),
          certificate_password: '',
        }),
      ).toBe(false);
    });

    it('builds the template payload with sorted reminders and the amount as a decimal string', () => {
      const template = {
        name: 'Large orders',
        document_type: 'purchase_order',
        required_level: 'FEA',
        jurisdiction: 'ZertES',
        provider_config_id: null,
        routing_mode: 'sequential',
        expiration_days: 10,
        reminder_days: [1, 5, 3],
        min_amount: '5000.00',
        amount_currency: 'CHF',
        is_active: true,
      } as EsigTemplate;
      const form = templateFormOf(template);
      const payload = templatePayloadOf(form);

      expect(payload.reminder_days).toEqual([5, 3, 1]);
      expect(payload.min_amount).toBe('5000.00');
      expect(payload.amount_currency).toBe('CHF');
      expect(templatePayloadOf({ ...form, min_amount: null })).toMatchObject({
        min_amount: null,
        amount_currency: null,
      });
    });

    it('limits the expiry to 1..90 days and the amount to zero or more', () => {
      const form = { ...templateFormOf(null), name: 'Rule' };

      expect(isTemplateFormValid(form)).toBe(true);
      expect(isTemplateFormValid({ ...form, expiration_days: 0 })).toBe(false);
      expect(isTemplateFormValid({ ...form, expiration_days: 91 })).toBe(false);
      expect(isTemplateFormValid({ ...form, min_amount: -1 })).toBe(false);
      expect(isTemplateFormValid({ ...form, name: '' })).toBe(false);
    });
  });
  describe('dual jurisdiction and the new providers', () => {
    const config = (
      id: string,
      provider: EsigProviderConfig['provider'],
      jurisdiction: EsigProviderConfig['jurisdiction'],
    ): EsigProviderConfig => ({ id, provider, jurisdiction }) as EsigProviderConfig;

    const lookups = {
      auth_methods: ['email_link', 'sms_otp', 'mobile_app', 'video_id'],
      capabilities: {
        native: { eIDAS: ['FES', 'FEA'], ZertES: ['FES', 'FEA'] },
        skribble: { eIDAS: ['FES', 'FEA', 'FEQ'], ZertES: ['FES', 'FEA', 'FEQ'] },
        deepsign: { eIDAS: ['FES', 'FEA', 'FEQ'], ZertES: ['FES', 'FEA', 'FEQ'] },
        aruba: { eIDAS: ['FES', 'FEA', 'FEQ'], ZertES: [] },
        swisscom: { eIDAS: [], ZertES: ['FES', 'FEA', 'FEQ'] },
      },
      provider_configs: [
        config('n', 'native', 'BOTH'),
        config('s', 'skribble', 'BOTH'),
        config('a', 'aruba', 'BOTH'),
        config('c', 'swisscom', 'CH'),
        config('d', 'deepsign', 'EU'),
      ],
    } as unknown as EsigLookups;

    it('splits a dual envelope into its two laws', () => {
      expect(jurisdictionParts('DUAL')).toEqual(['eIDAS', 'ZertES']);
      expect(jurisdictionParts('ZertES')).toEqual(['ZertES']);
    });

    it('issues a dual envelope only at the levels both laws allow', () => {
      expect(levelsOf(lookups, 'native', 'DUAL')).toEqual(['FES', 'FEA']);
      expect(levelsOf(lookups, 'skribble', 'DUAL')).toEqual(['FES', 'FEA', 'FEQ']);
      expect(levelsOf(lookups, 'aruba', 'DUAL')).toEqual([]);
      expect(levelsOf(null, 'native', 'DUAL')).toEqual([]);
    });

    it('offers for DUAL only configurations that cover both sides and can issue the tier', () => {
      expect(eligibleConfigs(lookups, 'FEQ', 'DUAL').map((c) => c.id)).toEqual(['s']);
      expect(eligibleConfigs(lookups, 'FES', 'DUAL').map((c) => c.id)).toEqual(['n', 's']);
      // A Swiss-only or EU-only configuration cannot serve a dual envelope.
      expect(eligibleConfigs(lookups, 'FES', 'DUAL').map((c) => c.id)).not.toContain('c');
      expect(eligibleConfigs(lookups, 'FES', 'DUAL').map((c) => c.id)).not.toContain('d');
    });

    it('keeps the single jurisdictions as they were', () => {
      expect(eligibleConfigs(lookups, 'FEQ', 'ZertES').map((c) => c.id)).toEqual(['s', 'c']);
      expect(eligibleConfigs(lookups, 'FEQ', 'eIDAS').map((c) => c.id)).toEqual(['s', 'a', 'd']);
    });

    it('asks the three new providers for their credentials', () => {
      expect(ESIG_CREDENTIAL_FIELDS.skribble.map((f) => f.key)).toEqual([
        'username',
        'api_key',
        'webhook_secret',
      ]);
      expect(ESIG_CREDENTIAL_FIELDS.deepsign.map((f) => f.key)).toEqual([
        'client_id',
        'client_secret',
        'webhook_secret',
      ]);
      expect(ESIG_CREDENTIAL_FIELDS.aruba.map((f) => f.key)).toEqual([
        'client_id',
        'client_secret',
        'signer_alias',
        'webhook_secret',
      ]);
      expect(ESIG_CREDENTIAL_FIELDS.skribble.find((f) => f.key === 'api_key')?.secret).toBe(true);
      expect(ESIG_CREDENTIAL_FIELDS.aruba.find((f) => f.key === 'signer_alias')?.secret).toBe(
        false,
      );
    });

    it('sends only the credential keys of the chosen provider', () => {
      const payload = providerPayloadOf({
        ...DEFAULT_PROVIDER_FORM,
        provider: 'aruba',
        name: 'Aruba',
        credentials: {
          client_id: 'id',
          signer_alias: 'alias',
          api_key: 'not-aruba',
          client_secret: ' ',
        },
      });

      expect(payload.credentials).toEqual({ client_id: 'id', signer_alias: 'alias' });
    });

    it('offers video identification from the advanced tier on and filters by the API lookups', () => {
      expect(authMethodsFor('skribble', 'FEA')).toContain('video_id');
      expect(authMethodsFor('deepsign', 'FEQ')).toContain('video_id');
      expect(authMethodsFor('aruba', 'FES')).toEqual(['sms_otp']);
      expect(authMethodsFor('native', 'FEA', lookups)).toEqual(['sms_otp']);
      expect(authMethodsFor('skribble', 'FEA', lookups)).toEqual([
        'sms_otp',
        'mobile_app',
        'video_id',
      ]);
      // An API that lists nothing leaves the static list as it is.
      expect(authMethodsFor('native', 'FEA', { auth_methods: [] })).toEqual([
        'sms_otp',
        'graphometric_tablet',
      ]);
    });
  });

  describe('placer geometry', () => {
    const box = (patch: Partial<EsigSignatureBox> = {}): EsigSignatureBox => ({
      page: 1,
      x: 0.2,
      y: 0.3,
      width: 0.28,
      height: 0.08,
      ...patch,
    });

    it('turns a client point into fractions of the page and keeps it inside', () => {
      const rect = { left: 100, top: 50, width: 400, height: 800 };

      expect(pointToFraction(300, 450, rect)).toEqual({ x: 0.5, y: 0.5 });
      expect(pointToFraction(0, 10_000, rect)).toEqual({ x: 0, y: 1 });
      expect(pointToFraction(10, 10, { left: 0, top: 0, width: 0, height: 0 })).toEqual({
        x: 0,
        y: 0,
      });
    });

    it('normalises a box to what the API accepts', () => {
      const normalised = normalizeBox({ page: 0.4, x: 0.95, y: -1, width: 0.01, height: 5 });

      expect(normalised).toEqual({ page: 1, x: 0.95, y: 0, width: 0.05, height: 1 });
      expect(isValidBox(normalised)).toBe(true);
      expect(isValidBox(box())).toBe(true);
      expect(isValidBox(box({ width: 0.04 }))).toBe(false);
      expect(isValidBox(box({ height: 0.02 }))).toBe(false);
      expect(isValidBox(box({ page: 0 }))).toBe(false);
      expect(isValidBox(box({ x: 0.9 }))).toBe(false);
    });

    it('resizes by the bottom-right corner within the limits and the page', () => {
      expect(resizeBoxByDelta(box(), 0.1, 0.1)).toMatchObject({ x: 0.2, y: 0.3, width: 0.38 });
      expect(resizeBoxByDelta(box(), -1, -1)).toMatchObject({ width: 0.05, height: 0.03 });
      const grown = resizeBoxByDelta(box(), 5, 5);

      expect(grown.x + grown.width).toBeCloseTo(1);
      expect(grown.y + grown.height).toBeCloseTo(1);
    });

    it('moves an existing box to the click and keeps its size, a first one gets the default', () => {
      const moved = placeBoxAt(box({ width: 0.4, height: 0.1 }), 3, 0.5, 0.5);

      expect(moved.page).toBe(3);
      expect(moved.width).toBe(0.4);
      expect(moved.x).toBeCloseTo(0.3);
      expect(placeBoxAt(null, 2, 0.5, 0.5)).toEqual(boxAt(2, 0.5, 0.5));
      expect(isValidBox(placeBoxAt(box(), 1, 1, 1))).toBe(true);
    });

    it('gives each signer a colour that cycles', () => {
      expect(signerColor(0)).toBe(SIGNER_COLORS[0]);
      expect(signerColor(SIGNER_COLORS.length)).toBe(SIGNER_COLORS[0]);
      expect(signerColor(-1)).toBe(SIGNER_COLORS[SIGNER_COLORS.length - 1]);
      expect(new Set(SIGNER_COLORS).size).toBe(SIGNER_COLORS.length);
    });

    it('clamps the zoom', () => {
      expect(clampZoom(10)).toBe(50);
      expect(clampZoom(1000)).toBe(250);
      expect(clampZoom(124.6)).toBe(125);
    });

    it('picks the next signer without a box, wrapping around', () => {
      const signers = [
        { uid: 'a', signature_box: box() },
        { uid: 'b', signature_box: null },
        { uid: 'c', signature_box: null },
      ];

      expect(nextUnplacedSigner(signers, 'a')).toBe('b');
      expect(nextUnplacedSigner(signers, 'b')).toBe('c');
      expect(nextUnplacedSigner(signers, 'c')).toBe('b');
      expect(
        nextUnplacedSigner(
          signers.map((s) => ({ ...s, signature_box: box() })),
          'a',
        ),
      ).toBeNull();
      expect(nextUnplacedSigner([], null)).toBeNull();
    });
  });

  describe('graphometric capture', () => {
    it('finds the recipients that wait for the tablet', () => {
      const open = { status: 'pending' } as const;

      expect(
        awaitsGraphometric(
          { auth_method: 'graphometric_tablet', role: 'SIGNER', status: 'pending' },
          open,
        ),
      ).toBe(true);
      expect(
        awaitsGraphometric(
          { auth_method: 'graphometric_tablet', role: 'SIGNER', status: 'signed' },
          open,
        ),
      ).toBe(false);
      expect(
        awaitsGraphometric({ auth_method: 'sms_otp', role: 'SIGNER', status: 'pending' }, open),
      ).toBe(false);
      expect(
        awaitsGraphometric(
          { auth_method: 'graphometric_tablet', role: 'CC_RECIPIENT', status: 'pending' },
          open,
        ),
      ).toBe(false);
      expect(
        awaitsGraphometric(
          { auth_method: 'graphometric_tablet', role: 'SIGNER', status: 'pending' },
          { status: 'completed' },
        ),
      ).toBe(false);
    });

    it('records a pen sample with pressure, time and tilt, scaled to the canvas', () => {
      const point = strokePointOf(
        { clientX: 160, clientY: 90, pressure: 0.7, pointerType: 'pen', tiltX: 12, tiltY: -4 },
        { left: 100, top: 50 },
        1000,
        1250.4,
        2,
        1,
      );

      expect(point).toEqual({
        x: 120,
        y: 80,
        pressure: 0.7,
        t: 250,
        stroke: 1,
        tilt_x: 12,
        tilt_y: -4,
      });
    });

    it('treats the missing pressure of a mouse as 0.5 and sends no tilt', () => {
      const point = strokePointOf(
        { clientX: 10, clientY: 10, pressure: 0, pointerType: 'mouse' },
        { left: 0, top: 0 },
        500,
        400,
      );

      expect(point.pressure).toBe(0.5);
      expect(point.t).toBe(0);
      expect('tilt_x' in point).toBe(false);
    });

    const points = (count: number, step: number): EsigGraphometricStroke[] =>
      Array.from({ length: count }, (_, index) => ({
        x: index,
        y: index,
        pressure: 0.5,
        t: index * step,
        stroke: 0,
      }));

    it('needs enough points over enough time for the API to accept the signature', () => {
      expect(isGraphometricComplete(points(1, 0))).toBe(false);
      // Enough points, but drawn in less than 150 ms: a scribble, not a signature.
      expect(isGraphometricComplete(points(MIN_GRAPHOMETRIC_POINTS, 5))).toBe(false);
      expect(isGraphometricComplete(points(MIN_GRAPHOMETRIC_POINTS - 1, 100))).toBe(false);
      expect(isGraphometricComplete(points(MIN_GRAPHOMETRIC_POINTS, 30))).toBe(true);
      expect(isGraphometricComplete([])).toBe(false);
    });

    it('numbers the pen-downs of the strokes', () => {
      const point = strokePointOf(
        { clientX: 1, clientY: 1, pressure: 0.5, pointerType: 'touch' },
        { left: 0, top: 0 },
        0,
        10,
        1,
        3,
      );

      expect(point.stroke).toBe(3);
    });

    it('builds the payload with the consents and no identity or image by default', () => {
      const many = points(MIN_GRAPHOMETRIC_POINTS, 30);

      expect(
        graphometricPayloadOf(
          many,
          { width: 640.4, height: 239.6 },
          { name: 'pen', pressure_supported: true },
        ),
      ).toEqual({
        strokes: many,
        canvas: { width: 640, height: 240 },
        device: { name: 'pen', pressure_supported: true },
        consent_terms: true,
        consent_legal: true,
      });
    });

    it('adds the visual signature and a cleaned identity to the payload', () => {
      const payload = graphometricPayloadOf(
        points(MIN_GRAPHOMETRIC_POINTS, 30),
        { width: 640, height: 240 },
        {},
        {
          image: 'data:image/png;base64,AAAA',
          consentTerms: true,
          consentLegal: true,
          identity: {
            id_document_type: 'identity_card',
            id_document_number: ' AB123 ',
            fiscal_code: ' rssmra80a01h501u ',
          },
        },
      );

      expect(payload.image).toBe('data:image/png;base64,AAAA');
      expect(payload.identity).toEqual({
        id_document_type: 'identity_card',
        id_document_number: 'AB123',
        fiscal_code: 'RSSMRA80A01H501U',
      });
      expect(
        graphometricPayloadOf(
          points(8, 30),
          { width: 1, height: 1 },
          {},
          {
            consentTerms: true,
            consentLegal: true,
            identity: { id_document_number: '  ', fiscal_code: '' },
          },
        ).identity,
      ).toBeUndefined();
    });

    it('asks for the identity document from the advanced tier on', () => {
      expect(graphometricIdentityMissing('FES', null)).toBe(false);
      expect(graphometricIdentityMissing('FEA', null)).toBe(true);
      expect(graphometricIdentityMissing('FEA', { id_document_type: 'passport' })).toBe(true);
      expect(
        graphometricIdentityMissing('FEA', {
          id_document_type: 'passport',
          id_document_number: 'X1',
        }),
      ).toBe(false);
    });

    it('can be sent only with strokes, both consents and, if needed, the identity', () => {
      const drawn = points(MIN_GRAPHOMETRIC_POINTS, 30);
      const consents = { consentTerms: true, consentLegal: true };
      const identity = { id_document_type: 'passport' as const, id_document_number: 'X1' };

      expect(canSubmitGraphometric(drawn, consents, 'FES')).toBe(true);
      expect(canSubmitGraphometric(drawn, { ...consents, consentLegal: false }, 'FES')).toBe(false);
      expect(canSubmitGraphometric(drawn, { ...consents, consentTerms: false }, 'FES')).toBe(false);
      expect(canSubmitGraphometric(drawn, consents, 'FEA')).toBe(false);
      expect(canSubmitGraphometric(drawn, { ...consents, identity }, 'FEA')).toBe(true);
      expect(canSubmitGraphometric(points(2, 30), { ...consents, identity }, 'FEA')).toBe(false);
    });
  });

  describe('validator helpers', () => {
    it('accepts the four signed formats and refuses anything else', () => {
      for (const name of ['a.pdf', 'B.P7M', 'c.xml', 'd.p7s']) {
        expect(validatorFileProblem({ name, size: 10 }), name).toBeNull();
      }
      expect(validatorFileProblem({ name: 'a.docx', size: 10 })).toBe(
        'signatures.validator.problemFormat',
      );
      expect(validatorFileProblem({ name: 'a.pdf', size: 15 * 1024 * 1024 + 1 })).toBe(
        'signatures.validator.problemSize',
      );
      expect(validatorFileProblem({ name: 'a.pdf', size: 0 })).toBe(
        'signatures.validator.problemEmpty',
      );
    });

    it('headlines a report as valid, valid with warnings or invalid', () => {
      expect(validatorVerdict({ is_valid: true, warnings: [] })).toBe('valid');
      expect(validatorVerdict({ is_valid: true, warnings: ['no_timestamp'] })).toBe('warnings');
      expect(validatorVerdict({ is_valid: false, warnings: [] })).toBe('invalid');
    });

    it('tells whether a certificate is inside its validity window', () => {
      const now = new Date('2027-01-01T00:00:00Z');

      expect(
        certificateCurrentlyValid(
          { valid_from: '2026-01-01T00:00:00Z', valid_to: '2028-01-01T00:00:00Z' },
          now,
        ),
      ).toBe(true);
      expect(
        certificateCurrentlyValid(
          { valid_from: '2024-01-01T00:00:00Z', valid_to: '2026-01-01T00:00:00Z' },
          now,
        ),
      ).toBe(false);
      expect(
        certificateCurrentlyValid({ valid_from: '2028-01-01T00:00:00Z', valid_to: null }, now),
      ).toBe(false);
      expect(certificateCurrentlyValid({ valid_from: null, valid_to: null }, now)).toBe(true);
    });
  });
});
