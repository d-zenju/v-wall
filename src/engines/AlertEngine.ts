import * as Speech from 'expo-speech';
import { Audio } from 'expo-av';
import { ProximityResult } from './ProximityCalculator';

const GPS_WARNING_INTERVAL_MS = 10_000;

// 警告閾値（大きい順に定義）
const THRESHOLDS = [50, 30, 10] as const;
type Threshold = (typeof THRESHOLDS)[number];

interface ThresholdState {
  triggered: boolean;
}

export class AlertEngine {
  private thresholdStates: Record<number, ThresholdState> = {
    50: { triggered: false },
    30: { triggered: false },
    10: { triggered: false },
  };

  private beepSound: Audio.Sound | null = null;
  private beepInterval: ReturnType<typeof setInterval> | null = null;
  private continuousInterval: ReturnType<typeof setInterval> | null = null;
  private gpsWarningInterval: ReturnType<typeof setInterval> | null = null;

  private lastProximity: ProximityResult | null = null;
  private isSpeaking = false;
  private speechQueue: string[] = [];

  async init(): Promise<void> {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
    });
  }

  // GPS 精度不良モード
  startGpsWarning(): void {
    this.stopBeep();
    this.stopContinuous();
    if (this.gpsWarningInterval) return;
    this.gpsWarningInterval = setInterval(() => {
      this.speak('GPS信号が不安定です');
    }, GPS_WARNING_INTERVAL_MS);
    this.speak('GPS信号が不安定です');
  }

  stopGpsWarning(): void {
    if (this.gpsWarningInterval) {
      clearInterval(this.gpsWarningInterval);
      this.gpsWarningInterval = null;
    }
  }

  // 距離更新を受け取り警告を判断
  update(proximity: ProximityResult): void {
    this.lastProximity = proximity;
    const dist = proximity.distanceM;

    // 壁から十分離れた場合に閾値をリセット
    if (dist > THRESHOLDS[0] + 5) {
      this.resetThresholds();
      this.stopBeep();
      this.stopContinuous();
      return;
    }

    // 10m 以内: 継続的更新
    if (dist <= 10) {
      this.checkThreshold(10, proximity);
      this.startContinuous(proximity);
      this.setBeep(5);
      return;
    }

    this.stopContinuous();

    if (dist <= 30) {
      this.checkThreshold(30, proximity);
      this.setBeep(1);
    } else if (dist <= 50) {
      this.checkThreshold(50, proximity);
      this.stopBeep();
    }
  }

  stop(): void {
    this.stopBeep();
    this.stopContinuous();
    this.stopGpsWarning();
    Speech.stop();
  }

  private checkThreshold(threshold: Threshold, proximity: ProximityResult): void {
    if (!this.thresholdStates[threshold].triggered) {
      this.thresholdStates[threshold].triggered = true;
      const urgency = threshold <= 10 ? '危険！' : '注意、';
      const msg = `${urgency}岸壁まで${proximity.directionText}、${Math.round(proximity.distanceM)}メートル`;
      this.speak(msg);
    }
  }

  private startContinuous(proximity: ProximityResult): void {
    if (this.continuousInterval) return;
    this.continuousInterval = setInterval(() => {
      if (this.lastProximity) {
        const msg = `危険！${this.lastProximity.directionText}、${Math.round(this.lastProximity.distanceM)}メートル`;
        this.speak(msg);
      }
    }, 2_000);
  }

  private stopContinuous(): void {
    if (this.continuousInterval) {
      clearInterval(this.continuousInterval);
      this.continuousInterval = null;
    }
  }

  // ビープ音をHz単位で設定（1=1回/秒、5=5回/秒）
  private setBeep(hz: number): void {
    const intervalMs = Math.round(1000 / hz);
    if (this.beepInterval) {
      clearInterval(this.beepInterval);
    }
    this.beepInterval = setInterval(() => this.playBeep(), intervalMs);
  }

  private stopBeep(): void {
    if (this.beepInterval) {
      clearInterval(this.beepInterval);
      this.beepInterval = null;
    }
    this.beepSound?.stopAsync();
  }

  private async playBeep(): Promise<void> {
    try {
      const { sound } = await Audio.Sound.createAsync(
        require('../../assets/beep.wav'),
        { shouldPlay: true, volume: 1.0 },
      );
      this.beepSound = sound;
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          sound.unloadAsync();
        }
      });
    } catch {
      // ビープ音ファイルが無くても動作を止めない
    }
  }

  private speak(text: string): void {
    this.speechQueue.push(text);
    if (!this.isSpeaking) {
      this.processQueue();
    }
  }

  private processQueue(): void {
    if (this.speechQueue.length === 0) {
      this.isSpeaking = false;
      return;
    }
    this.isSpeaking = true;
    const text = this.speechQueue.shift()!;
    Speech.speak(text, {
      language: 'ja-JP',
      rate: 1.1,
      onDone: () => this.processQueue(),
      onError: () => this.processQueue(),
    });
  }

  private resetThresholds(): void {
    for (const t of THRESHOLDS) {
      this.thresholdStates[t].triggered = false;
    }
  }
}
