import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { WorkflowApiService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkflowDesignerComponent } from './workflow-designer.component';

const envelope = <T>(data: T) => of({ success: true, message: '', data });

const refused = () => throwError(() => new Error('Refused'));

const node = (id: string, type: string, x = 0) => ({
  id,
  node_key: `${type}_1`,
  name: `${type} node`,
  node_type: type,
  position_x: x,
  position_y: 80,
  config: type === 'approval' ? { role: 'manager' } : null,
});

const definition = {
  id: 'd1',
  code: 'PO',
  name: 'Purchase approval',
  status: 'draft',
  nodes: [node('n1', 'start'), node('n2', 'approval', 220), node('n3', 'end', 440)],
  transitions: [
    { id: 't1', from_node_id: 'n1', to_node_id: 'n2' },
    { id: 't2', from_node_id: 'n2', to_node_id: 'n3' },
  ],
};

describe('WorkflowDesignerComponent', () => {
  const settle = async (): Promise<void> => {
    for (let round = 0; round < 2; round++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      fixture.detectChanges();
    }
  };

  const createApi = () => {
    let added = 0;
    return {
      getSubjectTypes: vi.fn(() => envelope([{ code: 'purchase_order' }])),
      getDefinitions: vi.fn(() => envelope([definition])),
      getDefinition: vi.fn(() => envelope(definition)),
      createDefinition: vi.fn(() => envelope({ id: 'd2' })),
      addNode: vi.fn(() => envelope(node(`new${++added}`, 'notification'))),
      updateNode: vi.fn(() => envelope({ ...node('n2', 'approval', 300), name: 'Renamed' })),
      deleteNode: vi.fn(() => envelope(null)),
      addTransition: vi.fn(() => envelope({ id: 't3', from_node_id: 'n1', to_node_id: 'n3' })),
      deleteTransition: vi.fn(() => envelope(null)),
      publishDefinition: vi.fn(() => envelope({ id: 'd1', status: 'published' })),
    };
  };

  const message = { success: vi.fn(), warning: vi.fn(), error: vi.fn() };
  let api: ReturnType<typeof createApi>;
  let fixture: ComponentFixture<WorkflowDesignerComponent>;
  let component: WorkflowDesignerComponent;

  beforeEach(async () => {
    vi.clearAllMocks();
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: WorkflowApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
      ],
    });
    fixture = TestBed.createComponent(WorkflowDesignerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle();
  });

  const open = async (): Promise<void> => {
    component.openDefinition('d1');
    fixture.detectChanges();
    await settle();
  };

  it('draws the graph of the chosen definition', async () => {
    component.openDefinition(null);
    expect(api.getDefinition).not.toHaveBeenCalled();

    await open();

    expect(component.edges().length).toBe(2);
    expect(component.problems()).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('approval node');
  });

  it('edits the name, position and configuration of a node', async () => {
    await open();
    component.select('n2');
    fixture.detectChanges();
    await settle();
    expect(component.draftConfig()).toContain('manager');

    component.draftConfig.set('[1]');
    expect(component.configInvalid()).toBe(true);
    await component.saveNode();
    expect(api.updateNode).not.toHaveBeenCalled();

    component.draftConfig.set('');
    component.draftName.set(' Renamed ');
    await component.saveNode();
    expect(api.updateNode).toHaveBeenCalledWith('d1', 'n2', {
      name: 'Renamed',
      position_x: 220,
      position_y: 80,
      config: {},
    });
    expect(component['nodeName']('n2')).toBe('Renamed');
    expect(component['nodeName']('missing')).toBe('missing');
  });

  it('adds, connects and removes nodes and transitions', async () => {
    await open();

    await component.addNode('approval');
    expect(api.addNode).toHaveBeenCalledWith(
      'd1',
      expect.objectContaining({ node_key: 'approval_2', node_type: 'approval' }),
    );
    expect(component.nodes().length).toBe(4);

    component.connectFrom.set('n1');
    component.connectTo.set('n1');
    expect(component.canConnect()).toBe(false);
    await component.connect();
    expect(api.addTransition).not.toHaveBeenCalled();
    component.connectTo.set('n3');
    await component.connect();
    expect(component.transitions().length).toBe(3);

    await component.removeTransition(component.transitions()[2]);
    expect(component.transitions().length).toBe(2);
    await component.removeNode(component.nodes()[1]);
    expect(component.nodes().map((item) => item.id)).not.toContain('n2');
    expect(component.transitions()).toEqual([]);
  });

  it('moves a dragged node and puts it back when the server refuses', async () => {
    await open();
    const dragged = component.nodes()[1];
    const event = (x: number) => ({ source: { reset: vi.fn() }, distance: { x, y: 0 } }) as never;

    await component.onDragEnded(dragged, event(0));
    expect(api.updateNode).not.toHaveBeenCalled();

    await component.onDragEnded(dragged, event(52));
    expect(api.updateNode).toHaveBeenCalledWith('d1', 'n2', { position_x: 270, position_y: 80 });

    api.updateNode.mockReturnValueOnce(refused());
    const moved = component.nodes()[1];
    await component.onDragEnded(moved, event(100));
    expect(component['position'](component.nodes()[1])).toEqual({ x: 270, y: 80 });
    expect(message.error).toHaveBeenCalledTimes(1);
  });

  it('publishes a complete graph only', async () => {
    await component.publish();
    expect(message.warning).toHaveBeenCalledTimes(1);

    await open();
    await component.publish();
    expect(component.definition()?.status).toBe('published');
    expect(api.getDefinitions).toHaveBeenCalledTimes(2);

    api.publishDefinition.mockReturnValueOnce(refused());
    await component.publish();
    expect(message.error).toHaveBeenCalledTimes(1);
  });

  it('reports the refusals of the canvas actions', async () => {
    await open();
    component.select('n2');
    component.connectFrom.set('n1');
    component.connectTo.set('n3');
    api.addNode.mockReturnValueOnce(refused());
    api.updateNode.mockReturnValueOnce(refused());
    api.addTransition.mockReturnValueOnce(refused());
    api.deleteTransition.mockReturnValueOnce(refused());
    api.deleteNode.mockReturnValueOnce(refused());
    api.getDefinition.mockReturnValueOnce(refused());
    api.getDefinitions.mockReturnValueOnce(refused());

    await component.addNode('end');
    await component.saveNode();
    await component.connect();
    await component.removeTransition(component.transitions()[0]);
    await component.removeNode(component.nodes()[0]);
    component.openDefinition('d1');
    component.loadDefinitions();

    expect(message.error).toHaveBeenCalledTimes(7);
    expect(component.busy()).toBe(false);
  });

  it('builds a linear workflow with the wizard', async () => {
    component.startWizard();
    expect(component.wizardStepValid()).toBe(false);
    component.patchWizard('code', ' PO ');
    component.patchWizard('name', ' Orders ');
    component.patchWizard('subjectType', 'purchase_order');
    expect(component.wizardStepValid()).toBe(true);

    component.wizardStep.set(1);
    component.setWizardStep(0, 'Finance');
    component.addWizardStep();
    component.setWizardStep(1, 'Manager');
    component.moveWizardStep(0, -1);
    component.moveWizardStep(1, -1);
    component.addWizardStep();
    component.removeWizardStep(2);
    expect(component.wizardApprovalNames()).toEqual(['Manager', 'Finance']);
    fixture.detectChanges();
    await settle();

    await component.finishWizard();

    expect(api.createDefinition).toHaveBeenCalledWith({
      code: 'PO',
      name: 'Orders',
      target_entity_type: 'purchase_order',
    });
    expect(api.addNode).toHaveBeenCalledTimes(4);
    expect(api.addTransition).toHaveBeenCalledTimes(3);
    expect(component.mode()).toBe('canvas');

    api.createDefinition.mockReturnValueOnce(refused());
    await component.finishWizard();
    expect(message.error).toHaveBeenCalledTimes(1);
  });
});
