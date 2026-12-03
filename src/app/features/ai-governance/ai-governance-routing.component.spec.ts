import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceRoutingComponent } from './ai-governance-routing.component';
import { all, baseProviders, byId, inBody, ok, ruleFixture, settle } from './ai-governance.testing';

describe('AiGovernanceRoutingComponent', () => {
  let fixture: ComponentFixture<AiGovernanceRoutingComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  const message = { success: vi.fn(), error: vi.fn() };

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(AiGovernanceRoutingComponent);
    await settle(fixture);
  }

  beforeEach(() => {
    api = {
      routingRules: vi.fn(() =>
        ok([
          ruleFixture(),
          ruleFixture({
            id: 'rule-2',
            data_sensitivity_class: 'public',
            primary_provider: 'openai_zdr',
            region_code: 'US',
            is_sovereign_local: false,
            zero_data_retention: false,
            is_sovereign: false,
            is_active: false,
          }),
        ]),
      ),
      createRoutingRule: vi.fn(() => ok(ruleFixture())),
      updateRoutingRule: vi.fn(() => ok(ruleFixture())),
      deleteRoutingRule: vi.fn(() => ok(null)),
      testRoutingRule: vi.fn(() =>
        ok({
          ok: true,
          results: [
            {
              which: 'primary',
              ok: true,
              provider: 'ollama',
              model: 'm',
              latency_ms: 42,
              error: null,
            },
          ],
        }),
      ),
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
    document.body
      .querySelectorAll('.cdk-overlay-container')
      .forEach((node) => (node.innerHTML = ''));
    vi.restoreAllMocks();
  });

  it('lists the rules with a sovereignty badge for each', async () => {
    await create();

    expect(all(fixture, '[data-testid^="rule-"]')).toHaveLength(2);
    expect(byId(fixture, 'sovereignty-rule-1')?.textContent).toContain('AI_GOV.SOVEREIGN');
    expect(byId(fixture, 'sovereignty-rule-2')?.textContent).toContain('AI_GOV.NOT_SOVEREIGN');
    expect(byId(fixture, 'rule-rule-1')?.textContent).toContain(
      'AI_GOV.SENSITIVITY_RESTRICTED_HR_HEALTH_LEGAL',
    );
  });

  it('tests the connection of a rule and reports the latency', async () => {
    await create();
    byId(fixture, 'test-rule-1')?.click();
    await settle(fixture);

    expect(api['testRoutingRule']).toHaveBeenCalledWith('rule-1');
    expect(message.success).toHaveBeenCalled();
  });

  it('reports a failed connection test', async () => {
    api['testRoutingRule'].mockReturnValue(
      ok({
        ok: false,
        results: [
          {
            which: 'primary',
            ok: false,
            provider: 'ollama',
            model: 'm',
            latency_ms: null,
            error: 'connection',
          },
        ],
      }),
    );
    await create();
    byId(fixture, 'test-rule-1')?.click();
    await settle(fixture);

    expect(message.error).toHaveBeenCalled();
  });

  it('adds a rule with a write only key and reloads the matrix', async () => {
    await create();
    byId(fixture, 'add')?.click();
    await settle(fixture);

    const model = inBody('f-model') as HTMLInputElement;
    model.value = 'llama3.1:70b';
    model.dispatchEvent(new Event('input'));
    const key = inBody('f-key') as HTMLInputElement;
    key.value = 'secret';
    key.dispatchEvent(new Event('input'));
    inBody('save')?.click();
    await settle(fixture);

    expect(api['createRoutingRule']).toHaveBeenCalledWith(
      expect.objectContaining({
        model_name: 'llama3.1:70b',
        api_key: 'secret',
        primary_provider: 'ollama',
        is_sovereign_local: true,
      }),
    );
    expect(api['routingRules']).toHaveBeenCalledTimes(2);
  });

  it('shows the refusal of an unsafe rule inside the form', async () => {
    api['createRoutingRule'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'unsafe' } })),
    );
    await create();
    byId(fixture, 'add')?.click();
    await settle(fixture);
    inBody('save')?.click();
    await settle(fixture);

    expect(inBody('form-error')?.textContent).toContain('unsafe');
  });

  it('edits a rule without sending an empty key and removes a rule', async () => {
    await create();
    byId(fixture, 'edit-rule-1')?.click();
    await settle(fixture);
    inBody('save')?.click();
    await settle(fixture);

    expect(api['updateRoutingRule']).toHaveBeenCalledWith(
      'rule-1',
      expect.objectContaining({ api_key: null, model_name: 'llama3.1:8b' }),
    );

    (
      fixture.componentInstance as unknown as {
        remove: (rule: ReturnType<typeof ruleFixture>) => void;
      }
    ).remove(ruleFixture());

    expect(api['deleteRoutingRule']).toHaveBeenCalledWith('rule-1');
  });

  it('shows an error when the rules cannot be loaded', async () => {
    api['routingRules'].mockReturnValue(throwError(() => new Error('boom')));
    await create();

    expect(byId(fixture, 'load-error')).not.toBeNull();
  });
});
