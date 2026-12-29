import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzModalService } from 'ng-zorro-antd/modal';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolDocumentsApiService } from '@core/api/tool-documents-api.service';
import type { ToolSender } from '@core/models/tool-documents.model';
import type { PdfPage } from './editor-model';
import { PdfEditorStore } from './editor-store';
import { PdfEditorDocument, PdfOpenError } from './pdf-editor-document.service';
import { PdfEditorComponent, senderOptions } from './pdf-editor.component';
import { unsavedWorkGuard } from './unsaved-work.guard';

const images = vi.hoisted(() => ({
  readImage: vi.fn(),
  cropSignature: vi.fn(),
  renderLine: vi.fn(),
  IMAGE_TYPES: ['image/png', 'image/jpeg'],
  IMAGE_MAX_FILE_BYTES: 100,
  CSS_FONTS: { sans: 'sans-serif', serif: 'serif', mono: 'monospace' },
}));
vi.mock('./editor-images', () => images);

const sheet: PdfPage = { index: 0, width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800] };

const sender: ToolSender = {
  name: 'Test SA',
  street: 'Via Uno',
  house_number: '2',
  postal_code: '6900',
  town: 'Lugano',
  country: 'CH',
  vat_number: '',
  iban: 'CH9300762011623852957',
};

describe('PdfEditorComponent', () => {
  let fixture: ComponentFixture<PdfEditorComponent>;
  let component: PdfEditorComponent;
  let store: PdfEditorStore;
  let document_: Record<
    'open' | 'close' | 'export' | 'hasText' | 'render' | 'textRuns',
    ReturnType<typeof vi.fn>
  >;
  let api: { sender: ReturnType<typeof vi.fn> };
  let confirm: ReturnType<typeof vi.fn>;
  let downloads: string[];
  let picker: HTMLInputElement;

  const file = new File(['%PDF-'], 'form.pdf');
  const opened = { pages: [sheet], widgets: [], values: {}, signed: false };
  const element = () => fixture.nativeElement as HTMLElement;
  const one = (id: string) => element().querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const open = async () => {
    await component['open']([file]);
    fixture.detectChanges();
  };
  const edit = () => {
    store.choose('check');
    store.place(0, { x: 10, y: 10 });
  };
  const picked = (chosen: File | undefined) =>
    ({ target: { files: chosen ? [chosen] : [], value: 'x' } }) as unknown as Event;

  beforeEach(() => {
    document_ = {
      open: vi.fn(() => Promise.resolve(opened)),
      close: vi.fn(),
      export: vi.fn(() => Promise.resolve({ bytes: new Uint8Array([1]), failed: [] })),
      hasText: vi.fn(() => Promise.resolve(true)),
      render: vi.fn(() => Promise.resolve()),
      textRuns: vi.fn(() => Promise.resolve([])),
    };
    api = { sender: vi.fn(() => of({ data: sender })) };
    confirm = vi.fn();
    downloads = [];
    URL.createObjectURL = vi.fn(() => 'blob:pdf');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    TestBed.configureTestingModule({
      providers: [{ provide: ToolDocumentsApiService, useValue: api }],
    });
    TestBed.overrideComponent(PdfEditorComponent, {
      set: {
        // The dialog service is replaced here: the module the component imports provides its own.
        providers: [
          { provide: PdfEditorDocument, useFactory: () => document_ },
          { provide: NzModalService, useValue: { confirm } },
          PdfEditorStore,
        ],
      },
    });
    fixture = TestBed.createComponent(PdfEditorComponent);
    component = fixture.componentInstance;
    store = fixture.debugElement.injector.get(PdfEditorStore);
    picker = document.createElement('input');
    vi.spyOn(picker, 'click').mockImplementation(() => undefined);
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

  it('asks for a file first and states its limits', () => {
    expect(element().querySelector('app-file-dropzone')).not.toBeNull();
    expect(one('pdf-limits')?.children).toHaveLength(5);
    expect(one('pdf-download')).toBeNull();
  });

  it('shows the pages of the opened file', async () => {
    document_.open.mockResolvedValue({ ...opened, signed: true });

    await open();

    expect(element().querySelectorAll('app-pdf-editor-page')).toHaveLength(1);
    expect(one('pdf-signed')).not.toBeNull();
    expect(one('pdf-flatten')).toBeNull();
  });

  it('offers to fix the fields of a form', async () => {
    document_.open.mockResolvedValue({
      ...opened,
      widgets: [
        {
          id: '1',
          name: 'a',
          page: 0,
          box: { x: 0, y: 0, width: 1, height: 1 },
          kind: 'text',
          options: [],
        },
      ],
    });

    await open();

    expect(one('pdf-flatten')).not.toBeNull();
  });

  it.each([
    [new PdfOpenError('encrypted'), 'TOOLS.PDF_EDITOR.OPEN_ENCRYPTED'],
    [new Error('other'), 'TOOLS.PDF_EDITOR.OPEN_INVALID'],
  ])('says why a file cannot be opened', async (error, key) => {
    document_.open.mockRejectedValue(error);

    await open();

    expect(component['openError']()).toEqual({ key, name: 'form.pdf' });
    expect(one('pdf-open-error')).not.toBeNull();
  });

  it('ignores a file that was replaced while it was read', async () => {
    document_.open.mockResolvedValue(null);

    await open();

    expect(component['fileName']()).toBeNull();
  });

  it('opens the file chosen to replace the current one', async () => {
    component['openPicked'](picked(undefined));
    component['openPicked'](picked(file));
    await fixture.whenStable();

    expect(document_.open).toHaveBeenCalledExactlyOnceWith(file);
  });

  it('closes at once when nothing was changed', async () => {
    await open();

    await component['close']();

    expect(confirm).not.toHaveBeenCalled();
    expect(document_.close).toHaveBeenCalled();
    expect(component['fileName']()).toBeNull();
  });

  it('asks before throwing away changes', async () => {
    await open();
    edit();
    confirm.mockImplementationOnce((options: { nzOnCancel: () => void }) => options.nzOnCancel());

    await component['close']();
    expect(component['fileName']()).toBe('form.pdf');

    confirm.mockImplementationOnce((options: { nzOnCancel: () => void }) => options.nzOnCancel());
    await open();
    expect(document_.open).toHaveBeenCalledTimes(1);

    confirm.mockImplementationOnce((options: { nzOnOk: () => void }) => options.nzOnOk());
    await component['close']();
    expect(component['fileName']()).toBeNull();
  });

  it('guards the route and the browser tab', async () => {
    const leave = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leave);
    expect(leave.defaultPrevented).toBe(false);
    expect(unsavedWorkGuard(component, null as never, null as never, null as never)).toBe(true);

    await open();
    edit();
    const again = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(again);

    expect(again.defaultPrevented).toBe(true);
  });

  it('removes the selected item with the keyboard and leaves the tool with Escape', async () => {
    await open();
    edit();
    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    expect(store.items()).toHaveLength(1);
    input.remove();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
    expect(store.items()).toEqual([]);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(store.tool()).toBe('select');
  });

  it('switches tools and shows their hint', async () => {
    await open();

    await component['choose']('cover', picker);
    fixture.detectChanges();
    expect(store.tool()).toBe('cover');
    expect(one('pdf-hint')).not.toBeNull();

    await component['choose']('cover', picker);
    expect(store.tool()).toBe('select');

    await component['choose']('date', picker);
    expect(store.prefill()).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);
  });

  it('leaves the text editing mode for a document without text', async () => {
    await open();
    document_.hasText.mockResolvedValue(false);

    await component['choose']('edit-text', picker);

    expect(store.tool()).toBe('select');
    expect(component['notice']()).toBe('TOOLS.PDF_EDITOR.NO_TEXT');
  });

  it('offers the company data once it is loaded', async () => {
    await open();

    await component['choose']('data', picker);
    await component['choose']('data', picker);
    await component['choose']('data', picker);
    fixture.detectChanges();

    expect(api.sender).toHaveBeenCalledTimes(1);
    expect(store.prefill()).toBe('Test SA');
    expect(element().querySelector('nz-select')).not.toBeNull();
  });

  it('reports company data that cannot be loaded', async () => {
    api.sender.mockReturnValue(throwError(() => new Error('offline')));
    await open();

    await component['choose']('data', picker);

    expect(component['notice']()).toBe('TOOLS.PDF_EDITOR.DATA_ERROR');
  });

  it('asks for a picture and readies it for placing', async () => {
    images.readImage.mockResolvedValue({ src: 'data:x', width: 2, height: 1 });
    await open();

    await component['choose']('image', picker);
    expect(picker.click).toHaveBeenCalled();
    await component['pickImage'](picked(new File(['x'], 'a.png', { type: 'image/png' })));

    expect(store.tool()).toBe('image');
    expect(store.image()).toEqual({ src: 'data:x', width: 2, height: 1, signature: false });
  });

  it('refuses pictures of the wrong type or unreadable ones', async () => {
    images.readImage.mockReset().mockRejectedValue(new Error('broken'));

    await component['pickImage'](picked(undefined));
    await component['pickImage'](picked(new File(['x'], 'a.svg', { type: 'image/svg+xml' })));
    expect(component['notice']()).toBe('TOOLS.PDF_EDITOR.IMAGE_REFUSED');
    expect(images.readImage).not.toHaveBeenCalled();

    await component['pickImage'](picked(new File(['x'], 'a.png', { type: 'image/png' })));
    expect(component['notice']()).toBe('TOOLS.PDF_EDITOR.IMAGE_ERROR');
  });

  it('takes a drawn signature and offers it again', async () => {
    images.cropSignature.mockResolvedValue({ src: 'data:s', width: 4, height: 2 });
    await open();

    await component['choose']('signature', picker);
    await component['useSignature']();
    expect(store.tool()).toBe('select');

    component['drawn'].set('data:drawn');
    await component['useSignature']();
    expect(store.tool()).toBe('signature');
    expect(store.image()?.signature).toBe(true);

    store.tool.set('select');
    await component['choose']('signature', picker);
    fixture.detectChanges();
    expect(one('pdf-signature-previous')).not.toBeNull();
    component['usePreviousSignature']();
    expect(store.tool()).toBe('signature');
  });

  it('reports an empty signature', async () => {
    images.cropSignature.mockResolvedValue(null);
    component['usePreviousSignature']();
    component['drawn'].set('data:drawn');

    await component['useSignature']();

    expect(component['notice']()).toBe('TOOLS.PDF_EDITOR.IMAGE_ERROR');
  });

  it('downloads the edited copy and forgets the changes', async () => {
    await open();
    edit();

    await component['download']();
    fixture.detectChanges();

    expect(document_.export).toHaveBeenCalledWith(
      expect.objectContaining({ pages: [sheet], fields: {}, flatten: false }),
    );
    expect(downloads).toHaveLength(1);
    expect(store.dirty()).toBe(false);
    expect(one('pdf-downloaded')).not.toBeNull();
  });

  it('names the fields that could not be filled and keeps the work', async () => {
    document_.export.mockResolvedValue({ bytes: new Uint8Array(), failed: ['name'] });
    await open();
    edit();

    await component['download']();
    fixture.detectChanges();

    expect(one('pdf-failed-fields')).not.toBeNull();
    expect(store.dirty()).toBe(true);
  });

  it('reports a copy that cannot be written', async () => {
    document_.export.mockRejectedValue(new Error('broken'));
    await component['download']();
    expect(document_.export).not.toHaveBeenCalled();

    await open();
    await component['download']();

    expect(component['saveFailed']()).toBe(true);
    expect(component['saving']()).toBe(false);
  });

  it('releases the document when the page is left', () => {
    fixture.destroy();

    expect(document_.close).toHaveBeenCalled();
  });
});

describe('senderOptions', () => {
  it('lists the company data that is filled in', () => {
    expect(senderOptions(sender).map((option) => option.value)).toEqual([
      'Test SA',
      'Via Uno 2',
      '6900 Lugano',
      'Test SA\nVia Uno 2\n6900 Lugano',
      'CH93 0076 2011 6238 5295 7',
    ]);
  });
});
