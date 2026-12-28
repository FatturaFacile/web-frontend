import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FileDropzoneComponent } from './file-dropzone.component';
import { FileRejection, formatFileSize, matchesAccept, selectFiles } from './file-dropzone.util';

const file = (name: string, type = '', size = 3): File =>
  new File([new Uint8Array(size)], name, { type });

describe('file selection rules', () => {
  it('accepts everything without an accept list', () => {
    expect(matchesAccept(file('a.bin'), [])).toBe(true);
  });

  it('matches extensions, MIME types and MIME families without regard to case', () => {
    expect(matchesAccept(file('STATEMENT.XML'), ['.xml'])).toBe(true);
    expect(matchesAccept(file('a', 'application/pdf'), ['application/PDF'])).toBe(true);
    expect(matchesAccept(file('a', 'image/png'), ['image/*'])).toBe(true);
    expect(matchesAccept(file('a.txt', 'text/plain'), ['.xml', 'image/*'])).toBe(false);
  });

  it('refuses by type, size and count', () => {
    const files = [file('a.txt'), file('b.pdf', '', 20), file('c.pdf'), file('d.pdf')];

    const result = selectFiles(files, { accept: ['.pdf'], maxSize: 10, multiple: false });

    expect(result.accepted.map((f) => f.name)).toEqual(['c.pdf']);
    expect(result.rejected.map((r) => [r.file.name, r.reason])).toEqual([
      ['a.txt', 'type'],
      ['b.pdf', 'size'],
      ['d.pdf', 'count'],
    ]);
  });

  it('accepts several files when multiple, with no size limit', () => {
    const result = selectFiles([file('a'), file('b')], {
      accept: [],
      maxSize: null,
      multiple: true,
    });

    expect(result.accepted).toHaveLength(2);
    expect(result.rejected).toEqual([]);
  });

  it('writes sizes in KB and MB', () => {
    expect(formatFileSize(10)).toBe('1 KB');
    expect(formatFileSize(512 * 1024)).toBe('512 KB');
    expect(formatFileSize(2.5 * 1024 * 1024)).toBe('2.5 MB');
  });
});

describe('FileDropzoneComponent', () => {
  let fixture: ComponentFixture<FileDropzoneComponent>;
  let element: HTMLElement;
  let accepted: File[][];
  let rejected: FileRejection[][];

  const picker = () => element.querySelector('input') as HTMLInputElement;
  const zone = () => element.querySelector('button') as HTMLButtonElement;

  const drag = (type: string, files: File[] = [], relatedTarget: Node | null = null): Event => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, {
      dataTransfer: { value: { files } },
      relatedTarget: { value: relatedTarget },
    });
    element.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FileDropzoneComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(FileDropzoneComponent);
    element = fixture.nativeElement as HTMLElement;
    accepted = [];
    rejected = [];
    fixture.componentInstance.filesSelected.subscribe((files) => accepted.push(files));
    fixture.componentInstance.filesRejected.subscribe((list) => rejected.push(list));
    fixture.componentRef.setInput('accept', ['.pdf']);
    fixture.detectChanges();
  });

  it('is a button, so it works with the keyboard, and opens the file dialog', () => {
    const click = vi.spyOn(picker(), 'click').mockImplementation(() => undefined);

    zone().click();

    expect(zone().type).toBe('button');
    expect(click).toHaveBeenCalled();
    expect(picker().accept).toBe('.pdf');
  });

  it('emits the dropped files and the refused ones with their reason', () => {
    drag('drop', [file('a.pdf'), file('b.txt')]);

    expect(accepted[0].map((f) => f.name)).toEqual(['a.pdf']);
    expect(rejected[0].map((r) => r.reason)).toEqual(['type']);
    expect(element.querySelectorAll('.rejections li')).toHaveLength(1);
  });

  it('emits the files chosen in the dialog', () => {
    Object.defineProperty(picker(), 'files', { value: [file('a.pdf')], configurable: true });

    picker().dispatchEvent(new Event('change'));

    expect(accepted).toHaveLength(1);
    expect(rejected).toHaveLength(0);
  });

  it('emits nothing for an empty selection', () => {
    drag('drop', []);

    expect(accepted).toEqual([]);
    expect(rejected).toEqual([]);
  });

  it('highlights the zone only while a file is dragged over it', () => {
    expect(drag('dragover').defaultPrevented).toBe(true);
    expect(zone().classList).toContain('over');

    drag('dragleave', [], zone());
    expect(zone().classList).toContain('over');

    drag('dragleave');
    expect(zone().classList).not.toContain('over');
  });

  it('ignores files while disabled but still stops the browser from opening them', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    drag('dragover');
    const drop = drag('drop', [file('a.pdf')]);

    expect(drop.defaultPrevented).toBe(true);
    expect(zone().disabled).toBe(true);
    expect(zone().classList).not.toContain('over');
    expect(accepted).toEqual([]);
  });

  it('shows the size limit and a custom label', () => {
    fixture.componentRef.setInput('maxSize', 1024 * 1024);
    fixture.componentRef.setInput('labelKey', 'CUSTOM.LABEL');
    fixture.componentRef.setInput('multiple', true);
    fixture.detectChanges();

    expect(element.querySelectorAll('.hint')).toHaveLength(2);
    expect(element.querySelector('.title')?.textContent).toContain('CUSTOM.LABEL');
  });
});
