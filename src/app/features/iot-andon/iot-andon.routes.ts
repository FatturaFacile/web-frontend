import { Routes } from '@angular/router';
import { IotStore } from './iot-andon.store';

/** Industrial IoT, OEE and Andon board (Mod 163). The parent route (`manufacturing/iot-andon`) guards the module. */
export const IOT_ANDON_ROUTES: Routes = [
  {
    path: '',
    providers: [IotStore],
    loadComponent: () => import('./iot-andon-shell.component').then((m) => m.IotAndonShellComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        data: { breadcrumb: 'NAV.IOT_ANDON_BOARD', title: 'PAGE_TITLE.IOT_ANDON_BOARD' },
        loadComponent: () => import('./andon-board.component').then((m) => m.AndonBoardComponent),
      },
      {
        path: 'downtime',
        data: { breadcrumb: 'NAV.IOT_ANDON_DOWNTIME', title: 'PAGE_TITLE.IOT_ANDON_DOWNTIME' },
        loadComponent: () => import('./downtime.component').then((m) => m.DowntimeComponent),
      },
      {
        path: 'energy',
        data: { breadcrumb: 'NAV.IOT_ANDON_ENERGY', title: 'PAGE_TITLE.IOT_ANDON_ENERGY' },
        loadComponent: () => import('./energy.component').then((m) => m.EnergyComponent),
      },
      {
        path: 'gateways',
        data: { breadcrumb: 'NAV.IOT_ANDON_GATEWAYS', title: 'PAGE_TITLE.IOT_ANDON_GATEWAYS' },
        loadComponent: () => import('./gateways.component').then((m) => m.GatewaysComponent),
      },
    ],
  },
];
