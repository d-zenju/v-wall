import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { LocationEngine, SailorLocation, GPS_ACCURACY_WARNING } from '../engines/LocationEngine';
import { AlertEngine } from '../engines/AlertEngine';
import { WallManager } from '../data/WallManager';
import { calcProximity, ProximityResult } from '../engines/ProximityCalculator';
import {
  initBackgroundInstances,
  startBackgroundLocation,
  stopBackgroundLocation,
} from '../tasks/backgroundLocation';

type Props = NativeStackScreenProps<RootStackParamList, 'Sailor'>;

type Status = 'idle' | 'running' | 'gps_poor';

export default function SailorScreen({ navigation }: Props) {
  const [status, setStatus] = useState<Status>('idle');
  const [lastAlert, setLastAlert] = useState<string>('');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);

  const locationEngine = useRef<LocationEngine | null>(null);
  const alertEngine = useRef<AlertEngine>(new AlertEngine());
  const wallManager = useRef<WallManager>(new WallManager());
  const adminPressStart = useRef<number>(0);

  // 長押し5秒で管理者画面へ
  const handleAdminPressIn = useCallback(() => {
    adminPressStart.current = Date.now();
  }, []);
  const handleAdminPressOut = useCallback(() => {
    if (Date.now() - adminPressStart.current >= 5000) {
      navigation.navigate('Admin');
    }
  }, [navigation]);

  const handleLocationUpdate = useCallback(
    (loc: SailorLocation) => {
      setGpsAccuracy(loc.gpsAccuracy);

      if (loc.gpsAccuracy > GPS_ACCURACY_WARNING) {
        setStatus('gps_poor');
        alertEngine.current.startGpsWarning();
        return;
      }

      setStatus('running');
      alertEngine.current.stopGpsWarning();

      const wall = wallManager.current.getLineString();
      const proximity = calcProximity(loc, wall);

      alertEngine.current.update(proximity);
      setLastAlert(formatAlert(proximity));
    },
    [],
  );

  const startMonitoring = useCallback(async () => {
    try {
      await wallManager.current.load();
      await alertEngine.current.init();

      initBackgroundInstances(alertEngine.current, wallManager.current);

      locationEngine.current = new LocationEngine(handleLocationUpdate);
      await locationEngine.current.start();
      await startBackgroundLocation();

      setStatus('running');
      AccessibilityInfo.announceForAccessibility('v-wall 開始しました。岸壁の監視を開始します。');
    } catch (e) {
      setLastAlert(`起動エラー: ${String(e)}`);
    }
  }, [handleLocationUpdate]);

  const stopMonitoring = useCallback(async () => {
    locationEngine.current?.stop();
    locationEngine.current = null;
    alertEngine.current.stop();
    await stopBackgroundLocation();
    setStatus('idle');
    AccessibilityInfo.announceForAccessibility('v-wall を停止しました。');
  }, []);

  useEffect(() => {
    return () => {
      locationEngine.current?.stop();
      alertEngine.current.stop();
    };
  }, []);

  const statusText = STATUS_TEXT[status];
  const isRunning = status !== 'idle';

  return (
    <View style={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        v-wall
      </Text>

      <Text
        style={[styles.statusText, status === 'gps_poor' && styles.statusWarning]}
        accessibilityLiveRegion="polite"
      >
        {statusText}
      </Text>

      {gpsAccuracy !== null && (
        <Text style={styles.accuracyText}>
          GPS精度: {Math.round(gpsAccuracy)}m
        </Text>
      )}

      <Pressable
        style={[styles.button, isRunning ? styles.buttonStop : styles.buttonStart]}
        onPress={isRunning ? stopMonitoring : startMonitoring}
        accessibilityLabel={isRunning ? '監視を停止する' : '監視を開始する'}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>
          {isRunning ? '停止' : '開始'}
        </Text>
      </Pressable>

      {lastAlert !== '' && (
        <View style={styles.alertBox} accessibilityLiveRegion="assertive">
          <Text style={styles.alertText}>{lastAlert}</Text>
        </View>
      )}

      {/* 管理者モード: 5秒長押しでアクセス */}
      <Pressable
        style={styles.adminArea}
        onPressIn={handleAdminPressIn}
        onPressOut={handleAdminPressOut}
        accessibilityLabel="管理者設定（長押し5秒）"
        accessibilityRole="button"
      >
        <Text style={styles.adminHint}>⚙</Text>
      </Pressable>
    </View>
  );
}

function formatAlert(p: ProximityResult): string {
  return `${p.directionText} ${Math.round(p.distanceM)}m`;
}

const STATUS_TEXT: Record<Status, string> = {
  idle: '停止中',
  running: '監視中',
  gps_poor: 'GPS信号不良',
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    color: '#fff',
    fontSize: 48,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  statusText: {
    color: '#4caf50',
    fontSize: 28,
    marginBottom: 8,
  },
  statusWarning: {
    color: '#ff9800',
  },
  accuracyText: {
    color: '#888',
    fontSize: 16,
    marginBottom: 32,
  },
  button: {
    width: 200,
    height: 200,
    borderRadius: 100,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 32,
  },
  buttonStart: {
    backgroundColor: '#1565c0',
  },
  buttonStop: {
    backgroundColor: '#b71c1c',
  },
  buttonText: {
    color: '#fff',
    fontSize: 40,
    fontWeight: 'bold',
  },
  alertBox: {
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    width: '100%',
    alignItems: 'center',
  },
  alertText: {
    color: '#ff5252',
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  adminArea: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    padding: 16,
  },
  adminHint: {
    color: '#333',
    fontSize: 24,
  },
});
