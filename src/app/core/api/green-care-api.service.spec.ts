import { apiCaseBuilders, describeApiCases, describeBlobCases } from '../../../testing/api-cases';
import { GreenCareApiService } from './green-care-api.service';

const { get, post, put, remove } = apiCaseBuilders<GreenCareApiService>('/green-care');

describeApiCases('GreenCareApiService', GreenCareApiService, [
  get((s) => s.getDashboard(2026), '/dashboard', { year: '2026' }),
  get((s) => s.getReference(), '/reference'),
  get((s) => s.listSites(), '/sites'),
  post((s) => s.createSite({} as never), '/sites'),
  put((s) => s.updateSite('s1', {} as never), '/sites/s1'),
  remove((s) => s.deleteSite('s1'), '/sites/s1'),
  get((s) => s.listContracts(), '/contracts'),
  get((s) => s.getContract('c1'), '/contracts/c1'),
  post((s) => s.createContract({} as never), '/contracts'),
  put((s) => s.updateContract('c1', {} as never), '/contracts/c1'),
  remove((s) => s.deleteContract('c1'), '/contracts/c1'),
  post((s) => s.activateContract('c1'), '/contracts/c1/activate', {}),
  post((s) => s.suspendContract('c1'), '/contracts/c1/suspend', {}),
  post((s) => s.previewBilling('c1', {} as never), '/contracts/c1/billing-preview'),
  post((s) => s.generateInvoice('c1', {} as never), '/contracts/c1/generate-invoice'),
  get((s) => s.listCrews(), '/crews', { per_page: '100' }),
  post((s) => s.createCrew({} as never), '/crews'),
  put((s) => s.updateCrew('w1', {} as never), '/crews/w1'),
  remove((s) => s.deleteCrew('w1'), '/crews/w1'),
  get((s) => s.listLicenses(), '/licenses'),
  post((s) => s.createLicense({} as never), '/licenses'),
  put((s) => s.updateLicense('l1', {} as never), '/licenses/l1'),
  remove((s) => s.deleteLicense('l1'), '/licenses/l1'),
  get((s) => s.listRoutes(), '/routes'),
  get((s) => s.getRoute('r1'), '/routes/r1'),
  put((s) => s.updateRoute('r1', { stop_order: ['a'] }), '/routes/r1', { stop_order: ['a'] }),
  remove((s) => s.deleteRoute('r1'), '/routes/r1'),
  post((s) => s.optimizeRoutes({} as never), '/routes/optimize'),
  post(
    (s) => s.rescheduleForWeather({ from: '2026-01-01', to: '2026-01-07' }),
    '/routes/auto-reschedule-weather',
    { from: '2026-01-01', to: '2026-01-07' },
  ),
  post((s) => s.refreshWeather('r1'), '/routes/r1/refresh-weather', {}),
  post((s) => s.logIntervention('s1', {} as never), '/route-stops/s1/intervention'),
  post((s) => s.uploadPhotos('s1', 'before', [new File(['x'], 'a.jpg')]), '/route-stops/s1/photos'),
  get((s) => s.listTreatments(), '/treatments'),
  post((s) => s.createTreatment({} as never), '/treatments'),
  post((s) => s.validateLicense({} as never), '/treatments/validate-license'),
  get((s) => s.listSlips(), '/slips'),
  post((s) => s.createSlip({} as never), '/slips'),
  put((s) => s.updateSlip('w1', {} as never), '/slips/w1'),
  remove((s) => s.deleteSlip('w1'), '/slips/w1'),
  get((s) => s.getSlipSummary(), '/slips/summary'),
]);

describeBlobCases('GreenCareApiService', GreenCareApiService, [
  ['/green-care/treatments/export-pdf', (s) => s.exportTreatmentsPdf()],
]);
