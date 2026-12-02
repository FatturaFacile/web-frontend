import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QiActionPayload, QiEightDAction, TranslateService } from '@core';
import { ActionChange, EightDTasksComponent } from './eight-d-tasks.component';

const action = (overrides: Partial<QiEightDAction> = {}): QiEightDAction => ({
  id: 't1',
  kind: 'corrective',
  description: 'Replace the tool',
  assignee_id: 'u1',
  due_date: '2026-06-01',
  status: 'open',
  completed_at: null,
  is_overdue: false,
  ...overrides,
});

describe('EightDTasksComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: TranslateService,
          useValue: {
            currentLanguage: signal('en'),
            setLanguage: vi.fn(),
            translate: (key: string) => key,
            instant: (key: string) => key,
          },
        },
      ],
    });
  });

  async function render(
    actions: QiEightDAction[],
    readonly = false,
  ): Promise<ComponentFixture<EightDTasksComponent>> {
    const fixture = TestBed.createComponent(EightDTasksComponent);
    fixture.componentRef.setInput('kind', 'corrective');
    fixture.componentRef.setInput('actions', actions);
    fixture.componentRef.setInput('members', [{ id: 'u1', label: 'Mia' }]);
    fixture.componentRef.setInput('readonly', readonly);
    fixture.componentRef.setInput('now', new Date('2026-06-10T12:00:00'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const find = <T extends HTMLElement>(fixture: ComponentFixture<unknown>, name: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-test="${name}"]`);

  it('highlights a task past its due date and not a completed or future one', async () => {
    const fixture = await render([
      action({ id: 'late' }),
      action({ id: 'done', status: 'completed' }),
      action({ id: 'later', due_date: '2026-07-01' }),
    ]);

    expect(find(fixture, 'task-late')?.getAttribute('data-overdue')).toBe('true');
    expect(find(fixture, 'task-late')?.classList.contains('overdue')).toBe(true);
    expect(find(fixture, 'task-done')?.getAttribute('data-overdue')).toBe('false');
    expect(find(fixture, 'task-later')?.getAttribute('data-overdue')).toBe('false');
  });

  it('shows the assignee by name', async () => {
    const fixture = await render([action()]);

    expect(find(fixture, 'task-t1')?.textContent).toContain('Mia');
  });

  it('adds a task with the description, assignee and due date, then clears the form', async () => {
    const fixture = await render([]);
    const added: QiActionPayload[] = [];
    fixture.componentInstance.add.subscribe((payload) => added.push(payload));
    const add = () => find<HTMLButtonElement>(fixture, 'add-task') as HTMLButtonElement;
    expect(add().disabled).toBe(true);

    const description = find<HTMLInputElement>(fixture, 'task-description') as HTMLInputElement;
    description.value = 'Contain the lot';
    description.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(add().disabled).toBe(false);
    add().click();

    expect(added).toEqual([
      { kind: 'corrective', description: 'Contain the lot', assignee_id: null, due_date: null },
    ]);
    fixture.detectChanges();
    expect(add().disabled).toBe(true);
  });

  it('removes a task and lets a read only list show no form', async () => {
    const fixture = await render([action()]);
    const removed: string[] = [];
    fixture.componentInstance.remove.subscribe((id) => removed.push(id));

    find<HTMLButtonElement>(fixture, 'remove-task')?.click();
    expect(removed).toEqual(['t1']);

    const locked = await render([action()], true);
    expect(find(locked, 'remove-task')).toBeNull();
    expect(find(locked, 'add-task')).toBeNull();
  });

  it('reports a status change of a task', async () => {
    const fixture = await render([action()]);
    const changes: ActionChange[] = [];
    fixture.componentInstance.taskChange.subscribe((change) => changes.push(change));
    const component = fixture.componentInstance as unknown as {
      changeStatus(item: QiEightDAction, status: QiEightDAction['status']): void;
    };

    component.changeStatus(action(), 'completed');
    component.changeStatus(action(), 'open');

    expect(changes).toEqual([{ id: 't1', payload: { status: 'completed' } }]);
  });
});
