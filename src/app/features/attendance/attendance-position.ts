import { InjectionToken } from '@angular/core';
import { AttendancePosition } from '@core';

/** Reads the position of the device once, at the moment of the call; null when it is refused or unavailable. */
export type PositionReader = () => Promise<AttendancePosition | null>;

const TIMEOUT_MS = 10_000;

/**
 * One reading through the browser (`getCurrentPosition`): never `watchPosition`, never cached (`maximumAge: 0`)
 * and never stored by the client. It runs only when the employee clicks a punch or the position check.
 */
export const readBrowserPosition: PositionReader = () =>
  new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (reading) =>
        resolve({
          latitude: reading.coords.latitude,
          longitude: reading.coords.longitude,
          accuracy_meters: Number.isFinite(reading.coords.accuracy)
            ? reading.coords.accuracy
            : null,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, maximumAge: 0, timeout: TIMEOUT_MS },
    );
  });

export const ATTENDANCE_POSITION_READER = new InjectionToken<PositionReader>(
  'ATTENDANCE_POSITION_READER',
  { providedIn: 'root', factory: () => readBrowserPosition },
);
