import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { McpApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { catalog, connection, issued, meta } from './mcp.fixtures';
import { MCP_CALL_COLORS, MCP_STATUS_COLORS, McpConnectionsComponent, mcpToolKey } from './mcp-connections.component';

const translateSpy = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  currentLanguage: signal('en'),
};

describe('McpConnectionsComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let canWrite: boolean;

  const create = async () => {
    const fixture = TestBed.createComponent(McpConnectionsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    canWrite = true;
    api = {
      listConnections: vi.fn(() =>
        of({ data: [connection(), connection({ id: 'c-2', name: 'Old cursor', status: 'revoked', client_type: 'cursor' })], meta }),
      ),
      getCatalog: vi.fn(() => of({ data: catalog() })),
      listToolCalls: vi.fn(() => of({ data: [], meta })),
      createConnection: vi.fn(() => of({ data: issued() })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: McpApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    });
  });

  it('loads the connections and the catalogue on init and lists every connection with its status', async () => {
    const fixture = await create();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(api['listConnections']).toHaveBeenCalledTimes(1);
    expect(api['getCatalog']).toHaveBeenCalledTimes(1);
    expect(text).toContain('Claude Desktop of Mario');
    expect(text).toContain('Old cursor');
    expect(text).toContain('MCP.STATUS_ACTIVE');
    expect(text).toContain('MCP.STATUS_REVOKED');
    expect(text).toContain('https://example.test/api/mcp');
  });

  it('offers creation, editing, rotation and revocation only to users who can write, and never on revoked connections', async () => {
    const withWrite = await create();
    const element = withWrite.nativeElement as HTMLElement;
    expect(element.textContent).toContain('MCP.NEW_CONNECTION');
    expect(element.textContent).toContain('MCP.ROTATE');
    // The revoked connection has no action buttons: one row of actions only.
    expect(element.querySelectorAll('button[nz-popconfirm]').length).toBe(2);

    TestBed.resetTestingModule();
    canWrite = false;
    TestBed.configureTestingModule({
      providers: [
        { provide: McpApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => false } },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    });
    const readOnly = await create();
    const readOnlyText = (readOnly.nativeElement as HTMLElement).textContent ?? '';
    expect(readOnlyText).not.toContain('MCP.NEW_CONNECTION');
    expect(readOnlyText).not.toContain('MCP.ROTATE');
  });

  it('creates a connection with the read tools preselected and write tools off until the write scope is on', async () => {
    const fixture = await create();
    const component = fixture.componentInstance as unknown as {
      openCreate(): void;
      patchForm(p: { name: string }): void;
      setWrite(w: boolean): void;
      toggleTool(name: string, on: boolean): void;
      save(): Promise<void>;
      form(): { tools: string[]; write: boolean };
    };

    component.openCreate();
    expect(component.form().tools).toEqual(['search_invoices']);

    component.setWrite(true);
    component.toggleTool('create_draft_invoice', true);
    expect(component.form().tools).toEqual(['search_invoices', 'create_draft_invoice']);

    component.setWrite(false);
    expect(component.form().tools).toEqual(['search_invoices']);

    component.setWrite(true);
    component.toggleTool('create_draft_invoice', true);
    component.patchForm({ name: ' Mario ' });
    await component.save();

    expect(api['createConnection']).toHaveBeenCalledWith({
      name: 'Mario',
      client_type: 'claude_desktop',
      scopes: ['read', 'write'],
      allowed_tools: ['search_invoices', 'create_draft_invoice'],
      expires_at: null,
    });
  });

  it('maps statuses and tools to translation keys and colours', () => {
    expect(mcpToolKey('search_invoices', 'TITLE')).toBe('MCP.TOOL.SEARCH_INVOICES.TITLE');
    expect(mcpToolKey('get_cashflow_summary', 'DESC')).toBe('MCP.TOOL.GET_CASHFLOW_SUMMARY.DESC');
    expect(MCP_STATUS_COLORS).toEqual({ active: 'green', revoked: 'red', expired: 'orange' });
    expect(MCP_CALL_COLORS.denied).toBe('orange');
  });
});
