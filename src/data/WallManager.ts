import AsyncStorage from '@react-native-async-storage/async-storage';
import { FeatureCollection, LineString } from 'geojson';
import presetGeoJson from './todenBoriWall.geojson';

const STORAGE_KEY = 'vwall_custom_wall';
const SAFETY_MARGIN_KEY = 'vwall_safety_margin';
const DEFAULT_SAFETY_MARGIN = 5; // メートル

export interface WallData {
  geoJson: FeatureCollection<LineString>;
  safetyMarginMeters: number;
}

// GeoJSON の LineString を抽出
function extractLineString(fc: FeatureCollection): LineString {
  const feature = fc.features.find((f) => f.geometry.type === 'LineString');
  if (!feature) throw new Error('GeoJSON に LineString が見つかりません');
  return feature.geometry as LineString;
}

export class WallManager {
  private current: WallData;

  constructor() {
    this.current = {
      geoJson: presetGeoJson as unknown as FeatureCollection<LineString>,
      safetyMarginMeters: DEFAULT_SAFETY_MARGIN,
    };
  }

  async load(): Promise<void> {
    try {
      const [stored, marginStr] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEY),
        AsyncStorage.getItem(SAFETY_MARGIN_KEY),
      ]);

      if (stored) {
        this.current.geoJson = JSON.parse(stored) as FeatureCollection<LineString>;
      }
      if (marginStr) {
        this.current.safetyMarginMeters = parseFloat(marginStr);
      }
    } catch {
      // ロード失敗時はプリセットのまま使用
    }
  }

  async save(geoJson: FeatureCollection<LineString>, safetyMarginMeters: number): Promise<void> {
    this.current = { geoJson, safetyMarginMeters };
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(geoJson)),
      AsyncStorage.setItem(SAFETY_MARGIN_KEY, String(safetyMarginMeters)),
    ]);
  }

  async reset(): Promise<void> {
    await Promise.all([
      AsyncStorage.removeItem(STORAGE_KEY),
      AsyncStorage.removeItem(SAFETY_MARGIN_KEY),
    ]);
    this.current = {
      geoJson: presetGeoJson as unknown as FeatureCollection<LineString>,
      safetyMarginMeters: DEFAULT_SAFETY_MARGIN,
    };
  }

  getWallData(): WallData {
    return this.current;
  }

  getLineString(): LineString {
    return extractLineString(this.current.geoJson as unknown as FeatureCollection);
  }

  getSafetyMargin(): number {
    return this.current.safetyMarginMeters;
  }
}
