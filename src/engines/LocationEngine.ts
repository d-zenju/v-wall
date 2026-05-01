import * as Location from 'expo-location';
import { Magnetometer } from 'expo-sensors';
import { Subscription } from 'expo-sensors/build/DeviceSensor';

export interface SailorLocation {
  lat: number;
  lng: number;
  heading: number;    // 艇首方位（度、北=0、時計回り）
  speed: number;      // ノット
  gpsAccuracy: number; // メートル
  timestamp: number;
}

type LocationCallback = (loc: SailorLocation) => void;

const KNOTS_PER_MS = 1 / 514.444; // m/s → kt
const SPEED_THRESHOLD_HIGH = 0.8;  // kt: これ以上ならGPS方位のみ
const SPEED_THRESHOLD_LOW = 0.3;   // kt: これ以下ならコンパスのみ
export const GPS_ACCURACY_WARNING = 20;   // m: これ以上で精度不良フラグ

// 1次元 Kalman フィルター状態
interface KalmanState {
  x: number;  // 推定値
  p: number;  // 誤差共分散
}

function kalmanUpdate(state: KalmanState, measurement: number, accuracy: number): KalmanState {
  const Q = 0.001; // プロセスノイズ（GPSの動き）
  const R = Math.max(accuracy * accuracy, 15); // 観測ノイズ（精度に応じて変動）

  // 予測ステップ
  const p_pred = state.p + Q;

  // 更新ステップ
  const K = p_pred / (p_pred + R); // カルマンゲイン
  const x_new = state.x + K * (measurement - state.x);
  const p_new = (1 - K) * p_pred;

  return { x: x_new, p: p_new };
}

// 磁気センサーから方位角（度、北=0）を計算
function magnetometerToHeading(x: number, y: number): number {
  let angle = Math.atan2(y, x) * (180 / Math.PI);
  if (angle < 0) angle += 360;
  return angle;
}

// 2つの方位角を重み付き平均（0°/360°の折り返しを考慮）
function blendHeadings(gpsHeading: number, compassHeading: number, gpsWeight: number): number {
  const diff = ((gpsHeading - compassHeading + 540) % 360) - 180;
  return (compassHeading + diff * gpsWeight + 360) % 360;
}

export class LocationEngine {
  private callback: LocationCallback;
  private gpsSubscription: Location.LocationSubscription | null = null;
  private compassSubscription: Subscription | null = null;

  private latState: KalmanState = { x: 0, p: 1 };
  private lngState: KalmanState = { x: 0, p: 1 };
  private initialized = false;

  private compassHeading = 0;
  private lastGpsHeading = 0;
  private lastSpeed = 0;

  constructor(callback: LocationCallback) {
    this.callback = callback;
  }

  async start(): Promise<void> {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      throw new Error('位置情報の権限が拒否されました');
    }

    // コンパス（磁気センサー）を開始
    Magnetometer.setUpdateInterval(50);
    this.compassSubscription = Magnetometer.addListener(({ x, y }) => {
      this.compassHeading = magnetometerToHeading(x, y);
    });

    // GPS を開始
    this.gpsSubscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 500,
        distanceInterval: 0,
      },
      (position) => this.handleGpsUpdate(position),
    );
  }

  stop(): void {
    this.gpsSubscription?.remove();
    this.compassSubscription?.remove();
    this.gpsSubscription = null;
    this.compassSubscription = null;
    this.initialized = false;
  }

  private handleGpsUpdate(position: Location.LocationObject): void {
    const { latitude, longitude, accuracy, speed, heading } = position.coords;
    const accuracyM = accuracy ?? 999;
    const speedMs = speed ?? 0;
    const speedKt = speedMs / 0.514444;
    const gpsHeading = heading ?? this.lastGpsHeading;

    // Kalman フィルター適用
    if (!this.initialized) {
      this.latState = { x: latitude, p: 1 };
      this.lngState = { x: longitude, p: 1 };
      this.initialized = true;
    } else {
      this.latState = kalmanUpdate(this.latState, latitude, accuracyM);
      this.lngState = kalmanUpdate(this.lngState, longitude, accuracyM);
    }

    this.lastGpsHeading = gpsHeading;
    this.lastSpeed = speedKt;

    // 艇首方位の決定
    let finalHeading: number;
    if (speedKt >= SPEED_THRESHOLD_HIGH) {
      finalHeading = gpsHeading;
    } else if (speedKt <= SPEED_THRESHOLD_LOW) {
      finalHeading = this.compassHeading;
    } else {
      // 速度に応じて線形補間でブレンド
      const gpsWeight = (speedKt - SPEED_THRESHOLD_LOW) / (SPEED_THRESHOLD_HIGH - SPEED_THRESHOLD_LOW);
      finalHeading = blendHeadings(gpsHeading, this.compassHeading, gpsWeight);
    }

    this.callback({
      lat: this.latState.x,
      lng: this.lngState.x,
      heading: finalHeading,
      speed: speedKt,
      gpsAccuracy: accuracyM,
      timestamp: position.timestamp,
    });
  }
}
