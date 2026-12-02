import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { icons } from '../../../icons-provider';
import {
  CrmApiService,
  EightDContent,
  FiveWhysContent,
  InventoryApiService,
  IshikawaContent,
  NcrAnalysis,
  NcrCapa,
  NcrKpis,
  NcrRecord,
  QualityNcrApiService,
  SettingsApiService,
  TranslateService,
} from '@core';
import { CapaRegisterComponent } from './capa-register.component';
import { NcrCapaPanelComponent } from './ncr-capa-panel.component';
import { NcrDetailComponent } from './ncr-detail.component';
import { NcrEightDComponent } from './ncr-eight-d.component';
import { NcrEvidenceComponent } from './ncr-evidence.component';
import { NcrFiveWhysComponent } from './ncr-five-whys.component';
import { NcrFormDrawerComponent } from './ncr-form-drawer.component';
import { NcrIshikawaComponent } from './ncr-ishikawa.component';
import { NcrListComponent } from './ncr-list.component';
import { NcrRcaComponent } from './ncr-rca.component';
import { emptyEightD, emptyFiveWhys, emptyIshikawa } from './ncr.util';

const messageSpy = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
const translateSpy = {
  instant: vi.fn().mockImplementation((key: string) => key),
  translate: vi.fn().mockImplementation((key: string) => key),
};

const record: NcrRecord = {
  id: 'n1',
  number: 'NC-2027-0001',
  title: 'Out of tolerance gaskets',
  description: 'Diameter above limit',
  source: 'supplier',
  severity: 'major',
  priority: 'high',
  status: 'open',
  detected_at: '2027-07-12',
  due_date: '2027-07-30',
  is_overdue: false,
  department: 'Production',
  owner_id: 'u1',
  contact_id: null,
  product_id: null,
  stock_lot_id: null,
  lot_number: 'L-77',
  purchase_order_id: null,
  sales_order_id: null,
  production_order_id: null,
  inspection_plan_id: null,
  affected_quantity: '120.000',
  blocked_quantity: null,
  containment_action: 'Quarantined',
  containment_type: 'quarantine',
  containment_completed_at: null,
  non_quality_cost: '1500.50',
  cost_currency: 'EUR',
  root_cause: null,
  closed_at: null,
  closure_notes: null,
  capa_actions: [],
  rca_analyses: [],
  evidence: [],
  events: [
    {
      id: 'e1',
      event: 'raised',
      from_status: null,
      to_status: 'open',
      actor_id: 'u1',
      payload: null,
      created_at: '2027-07-12T09:00:00+00:00',
    },
  ],
};

const capa: NcrCapa = {
  id: 'c1',
  nonconformity_id: 'n1',
  number: 'CAPA-2027-0001',
  type: 'corrective',
  title: 'Replace the tool',
  description: null,
  owner_id: 'u1',
  due_date: '2027-08-10',
  status: 'completed',
  completed_at: '2027-07-20T09:00:00+00:00',
  effectiveness_check_due_date: '2027-09-10',
  effectiveness_checked_at: null,
  effectiveness_result: null,
  effectiveness_notes: null,
  is_overdue: false,
  is_verification_overdue: false,
  root_cause_analysis_id: null,
  follow_up_of_id: null,
  implementation_notes: null,
  verification_criteria: 'No returns',
  verification_delay_days: 60,
  evidence: [],
};

const kpis: NcrKpis = {
  open_nonconformities: {
    total: 3,
    overdue: 1,
    by_source: { supplier: 2, internal: 1 },
    by_severity: { critical: 1 },
    by_status: {},
  },
  capa: { open: 2, overdue: 1, ineffective: 0 },
  effectiveness: {
    pending: 1,
    overdue: 0,
    upcoming_30_days: 1,
    unscheduled: 0,
    not_effective: 0,
    effective: 2,
  },
};

const page = <T>(data: T) => of({ data, meta: { total: Array.isArray(data) ? data.length : 1 } });

function makeApi() {
  return {
    getKpis: vi.fn().mockReturnValue(page(kpis)),
    list: vi.fn().mockReturnValue(page([record])),
    get: vi.fn().mockReturnValue(page(record)),
    create: vi.fn().mockReturnValue(page(record)),
    update: vi.fn().mockReturnValue(page(record)),
    transition: vi.fn().mockReturnValue(page({ ...record, status: 'containment' })),
    completeContainment: vi.fn().mockReturnValue(page(record)),
    close: vi.fn().mockReturnValue(page({ ...record, status: 'closed' })),
    cancel: vi.fn().mockReturnValue(page({ ...record, status: 'cancelled' })),
    report: vi.fn().mockReturnValue(of(new Blob(['%PDF']))),
    listCapa: vi.fn().mockReturnValue(page([capa])),
    createCapa: vi.fn().mockReturnValue(page(capa)),
    startCapa: vi.fn().mockReturnValue(page(capa)),
    completeCapa: vi.fn().mockReturnValue(page(capa)),
    cancelCapa: vi.fn().mockReturnValue(page(capa)),
    scheduleVerification: vi.fn().mockReturnValue(page(capa)),
    verifyEffectiveness: vi.fn().mockReturnValue(page({ ...capa, status: 'ineffective' })),
    createAnalysis: vi.fn().mockReturnValue(page({})),
    updateAnalysis: vi.fn().mockReturnValue(page({})),
    concludeAnalysis: vi.fn().mockReturnValue(page({})),
    deleteAnalysis: vi.fn().mockReturnValue(of(undefined)),
    evidenceFile: vi.fn().mockReturnValue(of(new Blob(['x']))),
    uploadEvidence: vi.fn().mockReturnValue(page({})),
    uploadCapaEvidence: vi.fn().mockReturnValue(page({})),
    deleteEvidence: vi.fn().mockReturnValue(of(undefined)),
  };
}

function configure(api: ReturnType<typeof makeApi>, id = 'n1') {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideNzIcons(icons),
      { provide: QualityNcrApiService, useValue: api },
      {
        provide: SettingsApiService,
        useValue: { getTenantUsers: () => of({ data: [{ id: 'u1', name: 'Anna' }] }) },
      },
      { provide: CrmApiService, useValue: { getContacts: () => of({ data: [] }) } },
      { provide: InventoryApiService, useValue: { getProducts: () => of({ data: [] }) } },
      { provide: NzMessageService, useValue: messageSpy },
      { provide: NzModalService, useValue: { confirm: vi.fn() } },
      { provide: TranslateService, useValue: translateSpy },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => id } } } },
    ],
  });
}

describe('NcrListComponent', () => {
  let api: ReturnType<typeof makeApi>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = makeApi();
    configure(api);
  });

  it('loads the register page and the indicators', () => {
    const fixture = TestBed.createComponent(NcrListComponent);
    fixture.detectChanges();

    expect(api.list).toHaveBeenCalledWith({ page: 1, per_page: 25 });
    expect(api.getKpis).toHaveBeenCalled();
    expect(fixture.componentInstance.rows()).toHaveLength(1);
    expect(fixture.componentInstance.total()).toBe(1);
    expect(fixture.componentInstance.kpis()?.open_nonconformities.total).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('NC-2027-0001');
  });

  it('filters server side and goes back to the first page', () => {
    const fixture = TestBed.createComponent(NcrListComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.onQueryParams({ pageIndex: 3, pageSize: 25, sort: [], filter: [] });
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3 }));

    component.patch({ status: 'open', severity: 'critical' });
    expect(api.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, status: 'open', severity: 'critical' }),
    );

    component.toggleOverdue();
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ overdue: true }));
  });

  it('opens the workspace of a row and of a created record', () => {
    const fixture = TestBed.createComponent(NcrListComponent);
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.open(record);
    expect(navigate).toHaveBeenCalledWith(['/quality/nonconformities', 'n1']);

    fixture.componentInstance.created(record);
    expect(navigate).toHaveBeenCalledTimes(2);
  });

  it('reports a list failure', () => {
    api.list.mockReturnValue(throwError(() => new Error('boom')));
    const fixture = TestBed.createComponent(NcrListComponent);
    fixture.detectChanges();

    expect(messageSpy.error).toHaveBeenCalledWith('QUALITY_NCR.ACTION_ERROR');
  });
});

describe('NcrFormDrawerComponent', () => {
  let api: ReturnType<typeof makeApi>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = makeApi();
    configure(api);
  });

  it('sends the creation payload with the source and the trimmed values', () => {
    const fixture = TestBed.createComponent(NcrFormDrawerComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.form.patchValue({
      title: '  Cracked housing ',
      source: 'customer_complaint',
      severity: 'critical',
      priority: 'urgent',
      lot_number: 'L-1',
      affected_quantity: '10',
      cost_currency: 'chf',
    });
    component.save();

    expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Cracked housing',
        source: 'customer_complaint',
        severity: 'critical',
        priority: 'urgent',
        lot_number: 'L-1',
        affected_quantity: '10',
        cost_currency: 'CHF',
        stock_lot_id: null,
        due_date: null,
      }),
    );
  });

  it('updates an existing record without the source and rejects a malformed reference id', () => {
    const fixture = TestBed.createComponent(NcrFormDrawerComponent);
    fixture.componentRef.setInput('record', record);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.form.getRawValue().title).toBe('Out of tolerance gaskets');
    component.form.patchValue({ purchase_order_id: 'not-a-uuid' });
    expect(component.form.invalid).toBe(true);
    component.save();
    expect(api.update).not.toHaveBeenCalled();

    component.form.patchValue({ purchase_order_id: '' });
    component.save();
    expect(api.update).toHaveBeenCalledWith(
      'n1',
      expect.not.objectContaining({ source: expect.anything() }),
    );
  });
});

describe('NcrDetailComponent', () => {
  let api: ReturnType<typeof makeApi>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = makeApi();
    configure(api);
  });

  it('loads the workspace and offers the allowed workflow moves', () => {
    const fixture = TestBed.createComponent(NcrDetailComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(api.get).toHaveBeenCalledWith('n1');
    expect(component.open()).toBe(true);
    expect(component.step()).toBe(0);
    expect([...component.nexts()]).toEqual(['investigating', 'containment', 'rca_in_progress']);
  });

  it('moves the workflow, completes the containment and prints the report', () => {
    const fixture = TestBed.createComponent(NcrDetailComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    URL.createObjectURL = vi.fn().mockReturnValue('blob:x');
    URL.revokeObjectURL = vi.fn();

    component.move('containment');
    expect(api.transition).toHaveBeenCalledWith('n1', 'containment');
    component.investigate();
    expect(api.transition).toHaveBeenLastCalledWith('n1', 'investigating');
    component.completeContainment();
    expect(api.completeContainment).toHaveBeenCalledWith('n1');
    component.printReport();
    expect(api.report).toHaveBeenCalledWith('n1');
    expect(open).toHaveBeenCalled();
  });

  it('closes with optional notes and cancels only with a reason', () => {
    const fixture = TestBed.createComponent(NcrDetailComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.textDialog.set('close');
    component.text = ' Verified ';
    component.submitText();
    expect(api.close).toHaveBeenCalledWith('n1', 'Verified');

    component.textDialog.set('cancel');
    component.text = '';
    component.submitText();
    expect(api.cancel).not.toHaveBeenCalled();

    component.textDialog.set('cancel');
    component.text = 'Raised by mistake';
    component.submitText();
    expect(api.cancel).toHaveBeenCalledWith('n1', 'Raised by mistake');
  });

  it('shows no workflow actions once the record is closed', () => {
    api.get.mockReturnValue(page({ ...record, status: 'closed' }));
    const fixture = TestBed.createComponent(NcrDetailComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.open()).toBe(false);
    expect([...fixture.componentInstance.nexts()]).toEqual([]);
  });
});

describe('NcrCapaPanelComponent', () => {
  let api: ReturnType<typeof makeApi>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = makeApi();
    configure(api);
  });

  it('lists the actions of one non-conformity', () => {
    const fixture = TestBed.createComponent(NcrCapaPanelComponent);
    fixture.componentRef.setInput('nonconformityId', 'n1');
    fixture.detectChanges();

    expect(api.listCapa).toHaveBeenCalledWith(expect.objectContaining({ nonconformity_id: 'n1' }));
    expect(fixture.componentInstance.rows()).toHaveLength(1);
  });

  it('raises an action with the planned verification delay and the analysis reference', () => {
    const fixture = TestBed.createComponent(NcrCapaPanelComponent);
    fixture.componentRef.setInput('nonconformityId', 'n1');
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.openCreate();
    expect(component.canSubmit()).toBe(false);
    Object.assign(component.draft, {
      title: ' Replace the tool ',
      owner_id: 'u1',
      due_date: '2027-08-10',
      delay: 90,
      criteria: 'No returns',
      root_cause_analysis_id: 'a1',
    });
    expect(component.canSubmit()).toBe(true);
    component.submit();

    expect(api.createCapa).toHaveBeenCalledWith(
      expect.objectContaining({
        nonconformity_id: 'n1',
        type: 'corrective',
        title: 'Replace the tool',
        owner_id: 'u1',
        verification_delay_days: 90,
        verification_criteria: 'No returns',
        root_cause_analysis_id: 'a1',
      }),
    );
  });

  it('schedules the delayed check by date or delay and refuses an empty plan', () => {
    const fixture = TestBed.createComponent(NcrCapaPanelComponent);
    fixture.componentRef.setInput('nonconformityId', 'n1');
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.openDialog({
      kind: 'schedule',
      capa: {
        ...capa,
        effectiveness_check_due_date: null,
        verification_delay_days: null,
        verification_criteria: null,
      },
    });
    expect(component.canSubmit()).toBe(false);
    component.draft.delay = 30;
    component.draft.criteria = 'KPI < 1%';
    expect(component.canSubmit()).toBe(true);
    component.submit();

    expect(api.scheduleVerification).toHaveBeenCalledWith('c1', {
      effectiveness_check_due_date: null,
      verification_delay_days: 30,
      verification_criteria: 'KPI < 1%',
    });
  });

  it('records the effectiveness check and raises a follow-up only for a not effective result', () => {
    const fixture = TestBed.createComponent(NcrCapaPanelComponent);
    fixture.componentRef.setInput('nonconformityId', 'n1');
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.openDialog({ kind: 'verify', capa });
    component.draft.result = 'effective';
    component.draft.notes = 'No returns in 60 days';
    component.submit();
    expect(api.verifyEffectiveness).toHaveBeenLastCalledWith('c1', {
      result: 'effective',
      notes: 'No returns in 60 days',
      raise_follow_up: false,
    });

    component.openDialog({ kind: 'verify', capa });
    component.draft.result = 'not_effective';
    component.submit();
    expect(api.verifyEffectiveness).toHaveBeenLastCalledWith('c1', {
      result: 'not_effective',
      notes: null,
      raise_follow_up: true,
    });
  });

  it('completes, starts and cancels an action', () => {
    const fixture = TestBed.createComponent(NcrCapaPanelComponent);
    fixture.componentRef.setInput('nonconformityId', 'n1');
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.run({ ...capa, status: 'open' }, 'start');
    expect(api.startCapa).toHaveBeenCalledWith('c1');
    component.run(capa, 'cancel');
    expect(api.cancelCapa).toHaveBeenCalledWith('c1');

    component.openDialog({ kind: 'complete', capa });
    component.draft.notes = 'Tool replaced';
    component.submit();
    expect(api.completeCapa).toHaveBeenCalledWith('c1', 'Tool replaced', '2027-09-10');
  });

  it('shows the register filters in standalone mode and refetches on a filter', () => {
    const fixture = TestBed.createComponent(NcrCapaPanelComponent);
    fixture.componentRef.setInput('standalone', true);
    fixture.detectChanges();

    fixture.componentInstance.patch({ pending_verification: true });
    expect(api.listCapa).toHaveBeenLastCalledWith(
      expect.objectContaining({ pending_verification: true, page: 1 }),
    );
  });
});

describe('CapaRegisterComponent', () => {
  it('shows the effectiveness indicators', () => {
    vi.clearAllMocks();
    const api = makeApi();
    configure(api);
    const fixture = TestBed.createComponent(CapaRegisterComponent);
    fixture.detectChanges();

    expect(api.getKpis).toHaveBeenCalled();
    expect(fixture.componentInstance.kpis()?.effectiveness.pending).toBe(1);
  });
});

describe('analysis editors', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configure(makeApi());
  });

  it('adds, edits and removes the whys of a 5 Whys chain', () => {
    const fixture = TestBed.createComponent(NcrFiveWhysComponent);
    fixture.componentRef.setInput('content', emptyFiveWhys());
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.set(0, { answer: 'Tool worn' });
    component.add();
    component.set(1, { question: 'Why worn?', answer: 'No maintenance' });
    expect(component.content().whys).toEqual([
      { question: null, answer: 'Tool worn' },
      { question: 'Why worn?', answer: 'No maintenance' },
    ] satisfies FiveWhysContent['whys']);

    component.remove(0);
    expect(component.content().whys).toHaveLength(1);
  });

  it('keeps main causes and sub causes per category and draws the fishbone', () => {
    const fixture = TestBed.createComponent(NcrIshikawaComponent);
    fixture.componentRef.setInput('content', emptyIshikawa());
    fixture.componentRef.setInput('problem', 'Leaking gaskets');
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.addCause('machine');
    component.setCause('machine', 0, { text: 'Worn tool' });
    component.addSub('machine', 0);
    component.setSub('machine', 0, 0, 'No maintenance plan');
    const content: IshikawaContent = component.content();
    expect(content.categories.machine).toEqual([
      { text: 'Worn tool', sub_causes: ['No maintenance plan'] },
    ]);

    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('svg.fishbone line.bone')).toHaveLength(6);
    expect(fixture.nativeElement.querySelector('svg.fishbone').textContent).toContain('Worn tool');

    component.removeSub('machine', 0, 0);
    component.removeCause('machine', 0);
    expect(component.content().categories.machine).toEqual([]);
  });

  it('edits the eight disciplines and links only the other analyses', () => {
    const fixture = TestBed.createComponent(NcrEightDComponent);
    const analyses = [
      { id: 'a1', method: 'five_whys', problem_statement: 'P1' },
      { id: 'a2', method: 'eight_d', problem_statement: 'P2' },
    ] as NcrAnalysis[];
    fixture.componentRef.setInput('content', emptyEightD());
    fixture.componentRef.setInput('analyses', analyses);
    fixture.componentRef.setInput('currentId', 'a2');
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.patch('d1', { leader: 'Rossi' });
    component.addMember();
    component.setMember(0, { name: 'Verdi', role: 'Quality' });
    component.addIca();
    component.setIca(0, { description: '100% sort', verified: true });
    component.addPca();
    component.setPca(0, 'New tool');
    component.addMeasure();
    component.setMeasure(0, { type: 'fmea', description: 'Update FMEA' });
    const content: EightDContent = component.content();

    expect(content.d1).toEqual({
      leader: 'Rossi',
      sponsor: null,
      members: [{ name: 'Verdi', role: 'Quality' }],
    });
    expect(content.d3.actions[0]).toEqual({
      description: '100% sort',
      owner: null,
      verified: true,
    });
    expect(content.d5.selected_actions).toEqual(['New tool']);
    expect(content.d7.measures).toEqual([{ type: 'fmea', description: 'Update FMEA' }]);
    expect(component.linkable().map((analysis) => analysis.id)).toEqual(['a1']);

    component.removeMember(0);
    component.removeIca(0);
    component.removePca(0);
    component.removeMeasure(0);
    expect(component.content().d1.members).toEqual([]);
  });

  it('opens an analysis of the chosen method and saves a draft', () => {
    const api = makeApi();
    TestBed.resetTestingModule();
    configure(api);
    const analysis: NcrAnalysis = {
      id: 'a1',
      nonconformity_id: 'n1',
      method: 'five_whys',
      problem_statement: 'Leaks',
      root_cause: null,
      verification_notes: null,
      content: emptyFiveWhys(),
      status: 'draft',
      concluded_at: null,
      created_at: '2027-07-12T09:00:00+00:00',
    };
    const fixture = TestBed.createComponent(NcrRcaComponent);
    fixture.componentRef.setInput('nonconformityId', 'n1');
    fixture.componentRef.setInput('analyses', [analysis]);
    fixture.componentRef.setInput('editable', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.newMethod = 'ishikawa';
    component.newProblem = ' Leaks ';
    component.create();
    expect(api.createAnalysis).toHaveBeenCalledWith(
      'n1',
      expect.objectContaining({ method: 'ishikawa', problem_statement: 'Leaks' }),
    );

    component.setField('a1', 'root_cause', 'Worn tool');
    component.save(analysis);
    expect(api.updateAnalysis).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({ root_cause: 'Worn tool', problem_statement: 'Leaks' }),
    );

    // Saving drops the local edits (the analysis input is static here), so the conclusion starts from a new edit.
    component.setField('a1', 'root_cause', 'Worn tool');
    component.conclude(analysis);
    expect(api.concludeAnalysis).toHaveBeenCalledWith('a1', 'Worn tool');
  });
});

describe('NcrEvidenceComponent', () => {
  const photo = {
    id: 'e1',
    nonconformity_id: 'n1',
    capa_action_id: null,
    kind: 'photo',
    original_name: 'defect.jpg',
    mime_type: 'image/jpeg',
    size_bytes: 2048,
    caption: 'Defect',
    is_image: true,
    uploaded_by: 'u1',
    created_at: '2027-07-12T09:00:00+00:00',
    file_url: '/x',
  } as const;
  const document = {
    ...photo,
    id: 'e2',
    kind: 'document',
    original_name: 'report.pdf',
    mime_type: 'application/pdf',
    is_image: false,
  } as const;

  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn().mockReturnValue('blob:preview');
    URL.revokeObjectURL = vi.fn();
  });

  it('loads a preview only for the images and uploads with the caption', () => {
    const api = makeApi();
    configure(api);
    const fixture = TestBed.createComponent(NcrEvidenceComponent);
    fixture.componentRef.setInput('nonconformityId', 'n1');
    fixture.componentRef.setInput('evidence', [photo, document]);
    fixture.componentRef.setInput('editable', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(api.evidenceFile).toHaveBeenCalledTimes(1);
    expect(api.evidenceFile).toHaveBeenCalledWith('e1', 'inline');
    expect(component.previews()['e1']).toBe('blob:preview');

    const changed = vi.fn();
    component.changed.subscribe(changed);
    component.caption = ' Cracked ';
    const file = new File(['abc'], 'new.png', { type: 'image/png' });
    expect(component.beforeUpload({ ...file, size: file.size } as never)).toBe(false);
    expect(api.uploadEvidence).toHaveBeenCalled();
    expect(changed).toHaveBeenCalled();
  });

  it('uploads CAPA evidence under the action and refuses oversized files', () => {
    const api = makeApi();
    configure(api);
    const fixture = TestBed.createComponent(NcrEvidenceComponent);
    fixture.componentRef.setInput('nonconformityId', 'n1');
    fixture.componentRef.setInput('capaId', 'c1');
    fixture.componentRef.setInput('editable', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component.beforeUpload({ size: 11 * 1024 * 1024 } as never)).toBe(false);
    expect(messageSpy.error).toHaveBeenCalledWith('QUALITY_NCR.FILE_TOO_LARGE');
    expect(api.uploadCapaEvidence).not.toHaveBeenCalled();

    component.beforeUpload(new File(['abc'], 'tool.png') as never);
    expect(api.uploadCapaEvidence).toHaveBeenCalledWith('c1', expect.any(File), null);
  });
});
