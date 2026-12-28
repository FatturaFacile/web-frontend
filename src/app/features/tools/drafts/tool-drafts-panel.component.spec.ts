import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import { toolDraft, toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { ToolDraftsPanelComponent } from './tool-drafts-panel.component';
import { TOOL_DRAFT_AUTOSAVE_DELAY_MS } from './tool-drafts.store';

describe('ToolDraftsPanelComponent', () => {
  let fixture: ComponentFixture<ToolDraftsPanelComponent>;
  let component: ToolDraftsPanelComponent;
  let api: ReturnType<typeof toolDraftsApiMock>;
  let restored: Record<string, unknown>[];

  const rest = async () => {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TOOL_DRAFT_AUTOSAVE_DELAY_MS);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    api = toolDraftsApiMock();
    await TestBed.configureTestingModule({
      imports: [ToolDraftsPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToolDraftsApiService, useValue: api },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ToolDraftsPanelComponent);
    component = fixture.componentInstance;
    restored = [];
    component.restore.subscribe((payload) => restored.push(payload));
    fixture.componentRef.setInput('tool', 'working-hours');
    fixture.componentRef.setInput('value', { a: 1 });
    await rest();
  });

  afterEach(() => vi.useRealTimers());

  const element = () => fixture.nativeElement as HTMLElement;

  it('lists the drafts of its tool', () => {
    expect(api.list).toHaveBeenCalledWith('working-hours', { page: 1, per_page: 20 });
    expect(element().querySelector('.empty')).not.toBeNull();
  });

  it('stores nothing before a draft exists', async () => {
    fixture.componentRef.setInput('value', { a: 2 });
    await rest();

    expect(api.create).not.toHaveBeenCalled();
    expect(api.update).not.toHaveBeenCalled();
  });

  it('saves a new draft and then each change of it', async () => {
    component['rename'](' March ');
    await component['save']();
    await rest();
    expect(api.create).toHaveBeenCalledWith('working-hours', {
      title: 'March',
      schema_version: 1,
      payload: { a: 1 },
    });
    expect(api.update).not.toHaveBeenCalled();

    fixture.componentRef.setInput('value', { a: 2 });
    await rest();

    expect(api.update).toHaveBeenCalledWith(
      'working-hours',
      'new',
      expect.objectContaining({ payload: { a: 2 } }),
    );
  });

  it('refills the tool from an opened draft without saving it again', async () => {
    api.get.mockReturnValue(of({ data: toolDraft('d1', { a: 7 }) }));

    component['open']('d1');
    await rest();
    fixture.componentRef.setInput('value', { a: 7 });
    await rest();

    expect(restored).toEqual([{ a: 7 }]);
    expect(component['title']()).toBe('d1');
    expect(api.update).not.toHaveBeenCalled();
    expect(element().querySelector('[data-testid="draft-status"]')).not.toBeNull();

    component['close']();
    await rest();
    expect(element().querySelector('[data-testid="draft-status"]')).toBeNull();
  });

  it('removes and pages through drafts', async () => {
    component['remove']('d1');
    component['page'](2);
    component['reload']();
    await rest();

    expect(api.delete).toHaveBeenCalledWith('working-hours', 'd1');
    expect(api.list).toHaveBeenLastCalledWith('working-hours', { page: 2, per_page: 20 });
  });
});
