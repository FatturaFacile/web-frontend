import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CfDefinition, CfDefinitionPayload, CustomFieldsApiService, I18nService } from '@core';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { FieldEditorComponent } from './field-editor.component';

describe('FieldEditorComponent', () => {
  let fixture: ComponentFixture<FieldEditorComponent>;
  let component: FieldEditorComponent;
  let apiMock: { evaluateFormula: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    apiMock = {
      evaluateFormula: vi.fn().mockReturnValue(of({ data: { result: 42 } })),
    };

    TestBed.configureTestingModule({
      imports: [FieldEditorComponent],
      providers: [
        provideNzIcons(icons),
        { provide: CustomFieldsApiService, useValue: apiMock },
        { provide: I18nService, useValue: { currentLanguage: signal('en'), translate: (k: string) => k } },
      ],
    });

    fixture = TestBed.createComponent(FieldEditorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('entity', 'invoice');
    fixture.componentRef.setInput('standardFields', ['total', 'status']);
    fixture.componentRef.setInput('siblings', [
      { id: '1', key: 'discount', label: 'Discount', type: 'number' } as CfDefinition,
      { id: '2', key: 'notes', label: 'Notes', type: 'text' } as CfDefinition,
    ]);
    fixture.componentRef.setInput('referenceTargets', ['customer', 'supplier']);
    fixture.detectChanges();
  });

  it('auto-slugifies key from label until key is manually edited and emits text payload', () => {
    const emitted: CfDefinitionPayload[] = [];
    component.submitted.subscribe((p) => emitted.push(p));

    const p = component as unknown as {
      draft: () => { key: string; type: string };
      setLabel: (l: string) => void;
      patch: (c: Record<string, unknown>) => void;
      submit: () => void;
      canSubmit: () => boolean;
    };

    expect(p.canSubmit()).toBe(false);
    p.setLabel('My Custom Field');
    expect(p.draft().key).toBe('my_custom_field');
    expect(p.canSubmit()).toBe(true);

    p.patch({ key: 'custom_k', helpText: 'Help', placeholder: 'Enter...', defaultValue: 'abc', multiline: true });
    p.setLabel('Changed Label');
    expect(p.draft().key).toBe('custom_k');

    p.submit();
    expect(emitted.length).toBe(1);
    expect(emitted[0]).toMatchObject({
      entity_type: 'invoice',
      key: 'custom_k',
      type: 'text',
      label: 'Changed Label',
      default_value: 'abc',
      config: expect.objectContaining({ help_text: 'Help', placeholder: 'Enter...', multiline: true }),
    });
  });

  it('builds payloads for number, date, select, multiselect, and entity_reference types', () => {
    const emitted: CfDefinitionPayload[] = [];
    component.submitted.subscribe((p) => emitted.push(p));

    const p = component as unknown as {
      setLabel: (l: string) => void;
      patch: (c: Record<string, unknown>) => void;
      addOption: () => void;
      setOption: (i: number, c: Record<string, unknown>) => void;
      removeOption: (i: number) => void;
      submit: () => void;
    };

    p.setLabel('Amount');
    p.patch({ type: 'number', min: 0, max: 100, precision: 2, defaultValue: '15' });
    p.submit();
    expect(emitted[0].default_value).toBe(15);
    expect(emitted[0].config).toMatchObject({ min: 0, max: 100, precision: 2 });

    p.patch({ type: 'date', includeTime: true, defaultValue: '' });
    p.submit();
    expect(emitted[1].default_value).toBeNull();
    expect(emitted[1].config).toMatchObject({ include_time: true });

    p.patch({ type: 'select' });
    p.addOption();
    p.addOption();
    p.setOption(0, { value: 'a', label: 'Option A' });
    p.setOption(1, { value: 'b', label: '' });
    p.addOption();
    p.removeOption(2);
    p.submit();
    expect(emitted[2].config.options).toEqual([
      { value: 'a', label: 'Option A' },
      { value: 'b', label: 'b' },
    ]);

    p.patch({ type: 'entity_reference', targetEntity: 'customer' });
    p.submit();
    expect(emitted[3].config.target_entity).toBe('customer');
  });

  it('handles formula editing, variable insertion, local preview, and server evaluation', () => {
    const emitted: CfDefinitionPayload[] = [];
    component.submitted.subscribe((p) => emitted.push(p));

    const p = component as unknown as {
      setLabel: (l: string) => void;
      patch: (c: Record<string, unknown>) => void;
      insert: (t: string) => void;
      setSample: (v: string, val: string) => void;
      previewText: () => string;
      checkOnServer: () => void;
      serverResult: () => string | null;
      variableChoices: () => { value: string; label: string }[];
      ruleFields: () => { value: string; label: string }[];
      submit: () => void;
    };

    expect(p.variableChoices().map((v) => v.value)).toEqual(['total', 'status', 'custom.discount']);
    expect(p.ruleFields().map((v) => v.value)).toEqual(['total', 'status', 'custom.discount', 'custom.notes']);

    p.setLabel('Net');
    p.patch({ type: 'formula', expression: '' });
    p.insert('total');
    p.insert('-');
    p.insert('custom.discount');
    p.setSample('total', '100');
    p.setSample('custom.discount', '20');
    expect(p.previewText()).toBe('80');

    p.setSample('custom.discount', '');
    p.checkOnServer();
    expect(apiMock.evaluateFormula).toHaveBeenCalledWith('invoice', 'total - custom.discount', {
      total: 100,
      custom: { discount: null },
    });
    expect(p.serverResult()).toBe('42');

    apiMock.evaluateFormula.mockReturnValueOnce(of({ data: { result: null } }));
    p.checkOnServer();
    expect(p.serverResult()).toBe('—');

    apiMock.evaluateFormula.mockReturnValueOnce(throwError(() => new Error('Fail')));
    p.checkOnServer();
    expect(p.serverResult()).toBeNull();

    p.submit();
    expect(emitted[0]).toMatchObject({
      type: 'formula',
      default_value: null,
      is_required: false,
      required_rule: null,
    });
  });

  it('edits an existing definition and exposes field errors and cancel output', () => {
    const existing: CfDefinition = {
      id: 'def-1',
      entity_type: 'invoice',
      key: 'existing_key',
      label: 'Existing',
      type: 'text',
      is_required: true,
      grid_span: 12,
      show_in_grid: true,
      default_value: 'def',
      config: { help_text: 'h', placeholder: 'p', min_length: 1, max_length: 50, pattern: '^[a-z]+$' },
    } as CfDefinition;

    fixture.componentRef.setInput('definition', existing);
    fixture.componentRef.setInput('errors', { label: ['Required'] });
    fixture.detectChanges();

    const emitted: CfDefinitionPayload[] = [];
    const cancelledSpy = vi.fn();
    component.submitted.subscribe((p) => emitted.push(p));
    component.cancelled.subscribe(cancelledSpy);

    const p = component as unknown as {
      firstError: (path: string) => string;
      submit: () => void;
    };
    expect(p.firstError('label')).toBe('Required');
    expect(p.firstError('missing')).toBe('');

    p.submit();
    expect(emitted[0]).not.toHaveProperty('entity_type');
    expect(emitted[0]).not.toHaveProperty('key');

    component.cancelled.emit();
    expect(cancelledSpy).toHaveBeenCalledTimes(1);
  });
});
