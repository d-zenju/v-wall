import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { LatLng, MapPressEvent, Polyline } from 'react-native-maps';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';
import { WallManager } from '../data/WallManager';
import { lineString, featureCollection } from '@turf/helpers';

type Props = NativeStackScreenProps<RootStackParamList, 'Admin'>;

// 東電堀エリアの初期カメラ位置
const INITIAL_REGION = {
  latitude: 35.6515,
  longitude: 139.7925,
  latitudeDelta: 0.003,
  longitudeDelta: 0.003,
};

export default function AdminScreen({ navigation }: Props) {
  const wallManager = useRef(new WallManager());
  const [waypoints, setWaypoints] = useState<LatLng[]>([]);
  const [safetyMargin, setSafetyMargin] = useState(5);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    (async () => {
      await wallManager.current.load();
      const wall = wallManager.current.getLineString();
      const coords = (wall.coordinates as [number, number][]).map(([lng, lat]) => ({
        latitude: lat,
        longitude: lng,
      }));
      setWaypoints(coords);
      setSafetyMargin(wallManager.current.getSafetyMargin());
    })();
  }, []);

  const handleMapPress = useCallback((e: MapPressEvent) => {
    const { latitude, longitude } = e.nativeEvent.coordinate;
    setWaypoints((prev) => [...prev, { latitude, longitude }]);
    setIsDirty(true);
  }, []);

  const removeLastWaypoint = useCallback(() => {
    setWaypoints((prev) => prev.slice(0, -1));
    setIsDirty(true);
  }, []);

  const handleSave = useCallback(async () => {
    if (waypoints.length < 2) {
      Alert.alert('エラー', '仮想壁には2点以上必要です');
      return;
    }
    const coords = waypoints.map((p) => [p.longitude, p.latitude] as [number, number]);
    const geoJson = featureCollection([lineString(coords)]);
    await wallManager.current.save(geoJson as any, safetyMargin);
    setIsDirty(false);
    Alert.alert('保存完了', '仮想壁の設定を保存しました', [
      { text: 'OK', onPress: () => navigation.goBack() },
    ]);
  }, [waypoints, safetyMargin, navigation]);

  const handleReset = useCallback(() => {
    Alert.alert('リセット確認', 'プリセットに戻しますか？', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: 'リセット',
        style: 'destructive',
        onPress: async () => {
          await wallManager.current.reset();
          const wall = wallManager.current.getLineString();
          const coords = (wall.coordinates as [number, number][]).map(([lng, lat]) => ({
            latitude: lat,
            longitude: lng,
          }));
          setWaypoints(coords);
          setSafetyMargin(5);
          setIsDirty(false);
        },
      },
    ]);
  }, []);

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        initialRegion={INITIAL_REGION}
        onPress={handleMapPress}
      >
        {waypoints.length >= 2 && (
          <Polyline
            coordinates={waypoints}
            strokeColor="#ff5252"
            strokeWidth={3}
          />
        )}
      </MapView>

      <ScrollView style={styles.panel} contentContainerStyle={styles.panelContent}>
        <Text style={styles.label}>
          仮想壁: {waypoints.length} 点
        </Text>
        <Text style={styles.hint}>
          地図をタップしてウェイポイントを追加
        </Text>

        <View style={styles.row}>
          <Text style={styles.label}>安全マージン: {safetyMargin}m</Text>
          <View style={styles.marginButtons}>
            <Pressable
              style={styles.smallButton}
              onPress={() => { setSafetyMargin((v) => Math.max(1, v - 1)); setIsDirty(true); }}
            >
              <Text style={styles.smallButtonText}>－</Text>
            </Pressable>
            <Pressable
              style={styles.smallButton}
              onPress={() => { setSafetyMargin((v) => Math.min(20, v + 1)); setIsDirty(true); }}
            >
              <Text style={styles.smallButtonText}>＋</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.buttonRow}>
          <Pressable style={[styles.button, styles.buttonDelete]} onPress={removeLastWaypoint}>
            <Text style={styles.buttonText}>最後の点を削除</Text>
          </Pressable>
          <Pressable style={[styles.button, styles.buttonReset]} onPress={handleReset}>
            <Text style={styles.buttonText}>プリセットに戻す</Text>
          </Pressable>
        </View>

        <Pressable
          style={[styles.button, styles.buttonSave, !isDirty && styles.buttonDisabled]}
          onPress={handleSave}
          disabled={!isDirty}
        >
          <Text style={styles.buttonText}>保存</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  panel: {
    maxHeight: 260,
    backgroundColor: '#1a1a1a',
  },
  panelContent: {
    padding: 16,
    gap: 12,
  },
  label: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  hint: {
    color: '#888',
    fontSize: 13,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  marginButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  smallButton: {
    backgroundColor: '#333',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  smallButtonText: {
    color: '#fff',
    fontSize: 18,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    flex: 1,
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  buttonSave: {
    backgroundColor: '#1565c0',
  },
  buttonDelete: {
    backgroundColor: '#444',
  },
  buttonReset: {
    backgroundColor: '#555',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
});
