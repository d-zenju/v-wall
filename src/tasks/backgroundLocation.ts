import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import { calcProximity } from '../engines/ProximityCalculator';
import { AlertEngine } from '../engines/AlertEngine';
import { WallManager } from '../data/WallManager';
import { GPS_ACCURACY_WARNING } from '../engines/LocationEngine';

export const BACKGROUND_LOCATION_TASK = 'vwall-background-location';

// バックグラウンドタスクで使う共有インスタンス
// （フォアグラウンドと同じオブジェクトは共有できないため、別途生成）
let bgAlertEngine: AlertEngine | null = null;
let bgWallManager: WallManager | null = null;

export function initBackgroundInstances(alert: AlertEngine, wall: WallManager): void {
  bgAlertEngine = alert;
  bgWallManager = wall;
}

TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
  if (error || !bgAlertEngine || !bgWallManager) return;

  const { locations } = data as { locations: Location.LocationObject[] };
  const position = locations[locations.length - 1];
  if (!position) return;

  const { latitude, longitude, heading, speed, accuracy } = position.coords;
  const accuracyM = accuracy ?? 999;

  if (accuracyM > GPS_ACCURACY_WARNING) {
    bgAlertEngine.startGpsWarning();
    return;
  }
  bgAlertEngine.stopGpsWarning();

  const wall = bgWallManager.getLineString();
  const proximity = calcProximity(
    {
      lat: latitude,
      lng: longitude,
      heading: heading ?? 0,
      speed: (speed ?? 0) / 0.514444,
      gpsAccuracy: accuracyM,
      timestamp: position.timestamp,
    },
    wall,
  );

  bgAlertEngine.update(proximity);
});

export async function startBackgroundLocation(): Promise<void> {
  const { status } = await Location.requestBackgroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('バックグラウンド位置情報の権限が拒否されました');
  }

  const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
  if (!isRegistered) {
    await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: 1000,
      distanceInterval: 0,
      foregroundService: {
        notificationTitle: 'v-wall 動作中',
        notificationBody: '岸壁への接近を監視しています',
      },
      pausesUpdatesAutomatically: false,
    });
  }
}

export async function stopBackgroundLocation(): Promise<void> {
  const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
  if (isRegistered) {
    await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  }
}
