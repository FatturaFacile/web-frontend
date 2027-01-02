import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CfDefinition, CfForm, CustomFieldsApiService } from '@core';
import { renderPageWithEmptyBackend } from '../../../testing/component-smoke';
import { CustomFieldsBuilderComponent } from './form-builder.component';
import { DynamicCustomFieldsComponent } from './dynamic-custom-fields.component';
import { PrintTemplatesComponent } from './print-templates.component';

const PAGES: { name: string; component: Type<unknown>; endpoint: string }[] = [
  {
    name: 'form builder',
    component: CustomFieldsBuilderComponent,
    endpoint: '/custom-fields/definitions',
  },
  {
    name: 'print template list',
    component: PrintTemplatesComponent,
    endpoint: '/custom-fields/print-templates',
  },
];

function definition(key: string, overrides: Partial<CfDefinition> = {}): CfDefinition {
  return {
    id: `id-${key}`,
    entity_type: 'customer',
    key,
    label: `Label of ${key}`,
    type: 'text',
    config: {},
    default_value: null,
    is_required: false,
    required_rule: null,
    visibility_rule: null,
    tab_key: null,
    section_key: null,
    position: 0,
    grid_span: 12,
    is_active: true,
    show_in_grid: false,
    archived_at: null,
    ...overrides,
  };
}

const form: CfForm = {
  entity_type: 'customer',
  standard_fields: ['country'],
  fields: [
    definition('account_manager', { is_required: true }),
    definition('swiss_uid', {
      visibility_rule: {
        combinator: 'and',
        conditions: [{ field: 'country', operator: 'eq', value: 'CH' }],
      },
    }),
    definition('seats', { type: 'number', config: { min: 1 } }),
    definition('double_seats', { type: 'formula', config: { expression: 'custom.seats * 2' } }),
  ],
  layout: {
    tabs: [
      {
        key: 'main',
        label: 'Main',
        sections: [
          {
            key: 'basics',
            label: 'Basics',
            collapsible: false,
            collapsed: false,
            columns: 2,
            fields: ['account_manager', 'swiss_uid', 'seats', 'double_seats'],
          },
        ],
      },
    ],
  },
};

describe('custom fields pages', () => {
  for (const page of PAGES) {
    it(`renders the ${page.name} over an empty backend`, async () => {
      const { fixture, requests } = await renderPageWithEmptyBackend(page.component);

      expect(fixture.nativeElement.textContent).toBeDefined();
      expect(requests.some((request) => request.includes(page.endpoint))).toBe(true);
    });
  }

  it('renders the dynamic fields of an entity, hides the fields whose rule fails and reports the validity', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [DynamicCustomFieldsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNzDateFnsAdapter(),
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(DynamicCustomFieldsComponent);
    fixture.componentRef.setInput('entity', 'customer');
    fixture.componentRef.setInput('context', { country: 'IT' });
    const valid: boolean[] = [];
    fixture.componentInstance.validChange.subscribe((value) => valid.push(value));
    const http = TestBed.inject(HttpTestingController);

    fixture.detectChanges();

    for (let round = 0; round < 3; round++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
      for (const request of http.match(() => true)) {
        request.flush(
          request.request.url.includes('/translations/')
            ? { translations: {} }
            : {
                success: true,
                message: '',
                data: request.request.url.includes('/forms/customer') ? form : {},
              },
        );
      }
      fixture.detectChanges();
    }

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Label of account_manager');
    expect(text).toContain('Label of seats');
    expect(text).not.toContain('Label of swiss_uid');
    // The required account manager is empty, so the form is not valid.
    expect(valid.at(-1)).toBe(false);
  });

  it('asks once for a form that cannot be loaded', async () => {
    const getForm = vi.fn(() => throwError(() => new Error('offline')));
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [DynamicCustomFieldsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNzDateFnsAdapter(),
        { provide: CustomFieldsApiService, useValue: { getForm } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(DynamicCustomFieldsComponent);
    fixture.componentRef.setInput('entity', 'customer');

    fixture.detectChanges();
    await fixture.whenStable();

    expect(getForm).toHaveBeenCalledTimes(1);
  });
});
