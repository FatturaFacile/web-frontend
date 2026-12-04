import { Routes } from '@angular/router';

/**
 * Workshop and tire shop vertical (Mod 124): vehicle registry and 360 view, tire hotel with warehouse map and picking queue, bay planner, work
 * orders, seasonal campaigns, booking widget and tariffs. The parent route guards the module (see `app.routes.ts`).
 */
export const WORKSHOP_TIRE_SHOP_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    data: { breadcrumb: 'NAV.WTS_DASHBOARD', title: 'PAGE_TITLE.WTS_DASHBOARD' },
    loadComponent: () => import('./wts-dashboard.component').then((m) => m.WtsDashboardComponent),
  },
  {
    path: 'vehicles',
    data: { breadcrumb: 'NAV.WTS_VEHICLES', title: 'PAGE_TITLE.WTS_VEHICLES' },
    loadComponent: () => import('./wts-vehicles.component').then((m) => m.WtsVehiclesComponent),
  },
  {
    path: 'vehicles/:id',
    data: { breadcrumb: 'NAV.WTS_VEHICLE', title: 'PAGE_TITLE.WTS_VEHICLE' },
    loadComponent: () =>
      import('./wts-vehicle-detail.component').then((m) => m.WtsVehicleDetailComponent),
  },
  {
    path: 'tire-hotel',
    data: { breadcrumb: 'NAV.WTS_TIRE_HOTEL', title: 'PAGE_TITLE.WTS_TIRE_HOTEL' },
    loadComponent: () => import('./wts-tire-hotel.component').then((m) => m.WtsTireHotelComponent),
  },
  {
    path: 'warehouse-map',
    data: { breadcrumb: 'NAV.WTS_WAREHOUSE_MAP', title: 'PAGE_TITLE.WTS_WAREHOUSE_MAP' },
    loadComponent: () =>
      import('./wts-warehouse-map.component').then((m) => m.WtsWarehouseMapComponent),
  },
  {
    path: 'picking',
    data: { breadcrumb: 'NAV.WTS_PICKING', title: 'PAGE_TITLE.WTS_PICKING' },
    loadComponent: () => import('./wts-picking.component').then((m) => m.WtsPickingComponent),
  },
  {
    path: 'planner',
    data: { breadcrumb: 'NAV.WTS_PLANNER', title: 'PAGE_TITLE.WTS_PLANNER' },
    loadComponent: () => import('./wts-planner.component').then((m) => m.WtsPlannerComponent),
  },
  {
    path: 'work-orders',
    data: { breadcrumb: 'NAV.WTS_WORK_ORDERS', title: 'PAGE_TITLE.WTS_WORK_ORDERS' },
    loadComponent: () =>
      import('./wts-work-orders.component').then((m) => m.WtsWorkOrdersComponent),
  },
  {
    path: 'work-orders/:id',
    data: { breadcrumb: 'NAV.WTS_WORK_ORDER', title: 'PAGE_TITLE.WTS_WORK_ORDER' },
    loadComponent: () => import('./wts-work-order.component').then((m) => m.WtsWorkOrderComponent),
  },
  {
    path: 'campaigns',
    data: { breadcrumb: 'NAV.WTS_CAMPAIGNS', title: 'PAGE_TITLE.WTS_CAMPAIGNS' },
    loadComponent: () => import('./wts-campaigns.component').then((m) => m.WtsCampaignsComponent),
  },
  {
    path: 'booking',
    data: { breadcrumb: 'NAV.WTS_BOOKING', title: 'PAGE_TITLE.WTS_BOOKING' },
    loadComponent: () => import('./wts-booking.component').then((m) => m.WtsBookingComponent),
  },
  {
    path: 'tariffs',
    data: { breadcrumb: 'NAV.WTS_TARIFFS', title: 'PAGE_TITLE.WTS_TARIFFS' },
    loadComponent: () => import('./wts-tariffs.component').then((m) => m.WtsTariffsComponent),
  },
];
