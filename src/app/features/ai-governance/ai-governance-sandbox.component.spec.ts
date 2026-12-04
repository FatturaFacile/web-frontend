import { ComponentFixture, TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceSandboxComponent } from './ai-governance-sandbox.component';
import { baseProviders, byId, ok, previewFixture, settle } from './ai-governance.testing';

describe('AiGovernanceSandboxComponent', () => {
  let fixture: ComponentFixture<AiGovernanceSandboxComponent>;
  let api: { testRedaction: ReturnType<typeof vi.fn> };

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(AiGovernanceSandboxComponent);
    await settle(fixture);
  }

  async function run(): Promise<void> {
    byId(fixture, 'run')?.click();
    await settle(fixture);
  }

  beforeEach(() => {
    api = { testRedaction: vi.fn(() => ok(previewFixture())) };
    TestBed.configureTestingModule({
      providers: baseProviders([{ provide: AiGovernanceApiService, useValue: api }]) as never,
    });
  });

  afterEach(() => {
    fixture?.nativeElement.remove();
    vi.restoreAllMocks();
  });

  it('starts with a sample text and shows nothing until it runs', async () => {
    await create();

    expect((byId(fixture, 'text') as HTMLTextAreaElement).value).toContain('IBAN');
    expect(byId(fixture, 'redacted')).toBeNull();
  });

  it('shows the original and the redacted prompt side by side with the detected entities', async () => {
    await create();
    await run();

    expect(api.testRedaction).toHaveBeenCalledWith(
      expect.objectContaining({
        data_sensitivity_class: 'internal',
        feature_code: 'copilot',
        action_category: null,
        redaction_mode: null,
      }),
    );
    expect(byId(fixture, 'original')?.textContent).toContain('CH93');
    expect(byId(fixture, 'redacted')?.textContent).toBe('IBAN [IBAN_1] [PER_1]');
    expect(byId(fixture, 'entity-[IBAN_1]')?.textContent).toContain('AI_GOV.PII_IBAN');
    expect(byId(fixture, 'entity-[PER_1]')?.textContent).toContain('AI_GOV.PII_PER');
  });

  it('shows the route that would be taken with its sovereignty badge', async () => {
    await create();
    await run();

    expect(byId(fixture, 'route-allowed')).not.toBeNull();
    expect(byId(fixture, 'route-sovereignty')?.textContent).toContain('AI_GOV.SOVEREIGN');
    expect(byId(fixture, 'route')?.textContent).toContain('llama3.1:8b');
    expect(byId(fixture, 'hitl-required')).toBeNull();
  });

  it('warns when no compliant route exists and when a human review would follow', async () => {
    api.testRedaction.mockReturnValue(
      ok(
        previewFixture({
          routing: { allowed: false, reason: 'no_sovereign_route', route: null },
          requires_hitl: true,
        }),
      ),
    );
    await create();
    await run();

    expect(byId(fixture, 'route-blocked')).not.toBeNull();
    expect(byId(fixture, 'route-allowed')).toBeNull();
    expect(byId(fixture, 'hitl-required')).not.toBeNull();
  });

  it('says so when no personal data is found', async () => {
    api.testRedaction.mockReturnValue(
      ok(previewFixture({ entities: [], counts: {}, entity_count: 0 })),
    );
    await create();
    await run();

    expect(byId(fixture, 'no-entities')).not.toBeNull();
  });

  it('shows an error when the simulation fails', async () => {
    api.testRedaction.mockReturnValue(throwError(() => new Error('boom')));
    await create();
    await run();

    expect(byId(fixture, 'error')).not.toBeNull();
  });
});
