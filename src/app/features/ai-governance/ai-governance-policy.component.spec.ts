import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernancePolicyComponent } from './ai-governance-policy.component';
import { all, baseProviders, byId, ok, policyFixture, settle } from './ai-governance.testing';

describe('AiGovernancePolicyComponent', () => {
  let fixture: ComponentFixture<AiGovernancePolicyComponent>;
  let api: { policy: ReturnType<typeof vi.fn>; updatePolicy: ReturnType<typeof vi.fn> };
  const message = { success: vi.fn(), error: vi.fn() };

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(AiGovernancePolicyComponent);
    await settle(fixture);
  }

  beforeEach(() => {
    api = {
      policy: vi.fn(() => ok(policyFixture())),
      updatePolicy: vi.fn((body: object) => ok(policyFixture(body))),
    };
    TestBed.configureTestingModule({
      providers: baseProviders([
        { provide: AiGovernanceApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
      ]) as never,
    });
  });

  afterEach(() => {
    fixture?.nativeElement.remove();
    vi.restoreAllMocks();
  });

  it('shows the mode, the detectors and the review switches of the policy', async () => {
    await create();

    expect(all(fixture, 'div[data-testid^="detector-"]')).toHaveLength(13);
    expect(byId(fixture, 'mode-hint')?.textContent).toContain('AI_GOV.MODE_STRICT_HINT');
    expect((byId(fixture, 'detector-patterns-PER') as HTMLTextAreaElement).value).toBe('/FF-\\d+/');
  });

  it('saves every setting, the detectors with their patterns', async () => {
    await create();
    (byId(fixture, 'detector-patterns-IBAN') as HTMLTextAreaElement).value =
      '/AA-\\d+/\n\n  /BB-\\d+/ ';
    (byId(fixture, 'detector-patterns-IBAN') as HTMLTextAreaElement).dispatchEvent(
      new Event('input'),
    );
    byId(fixture, 'mode-balanced')?.querySelector('input')?.click();
    await settle(fixture);
    byId(fixture, 'save')?.click();
    await settle(fixture);

    const body = api.updatePolicy.mock.calls[0][0] as Record<string, unknown>;
    expect(body['default_redaction_mode']).toBe('balanced');
    expect(body['allowed_regions']).toEqual(['CH', 'EU']);
    expect(body['require_hitl_for_accounting']).toBe(true);
    expect((body['pii_entity_rules'] as Record<string, unknown>)['IBAN']).toEqual({
      enabled: true,
      patterns: ['/AA-\\d+/', '/BB-\\d+/'],
    });
    expect((body['pii_entity_rules'] as Record<string, unknown>)['PER']).toEqual({
      enabled: false,
      patterns: ['/FF-\\d+/'],
    });
    expect(message.success).toHaveBeenCalled();
  });

  it('shows the first validation error of a refused save', async () => {
    api.updatePolicy.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { errors: { vault_ttl_seconds: ['too small'] } },
          }),
      ),
    );
    await create();
    byId(fixture, 'save')?.click();
    await settle(fixture);

    expect(byId(fixture, 'save-error')?.textContent).toContain('too small');
  });

  it('shows an error when the policy cannot be loaded', async () => {
    api.policy.mockReturnValue(throwError(() => new Error('boom')));
    await create();

    expect(byId(fixture, 'load-error')).not.toBeNull();
    expect(byId(fixture, 'save')).toBeNull();
  });
});
