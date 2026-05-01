import nearestPointOnLine from '@turf/nearest-point-on-line';
import bearing from '@turf/bearing';
import distance from '@turf/distance';
import { point, lineString } from '@turf/helpers';
import { LineString } from 'geojson';
import { SailorLocation } from './LocationEngine';

export interface ProximityResult {
  distanceM: number;
  directionText: string;
  relativeBearing: number; // 艇首基準の角度（0=正面、90=右、180=真後ろ）
  absoluteBearing: number; // 北基準の絶対方位
}

// 相対角度（0〜360）を8方位の日本語テキストに変換
function bearingToText(relativeBearing: number): string {
  const b = ((relativeBearing % 360) + 360) % 360;
  if (b < 22.5 || b >= 337.5) return '正面';
  if (b < 67.5) return '右前方';
  if (b < 112.5) return '右';
  if (b < 157.5) return '右後方';
  if (b < 202.5) return '真後ろ';
  if (b < 247.5) return '左後方';
  if (b < 292.5) return '左';
  return '左前方';
}

export function calcProximity(
  loc: SailorLocation,
  wall: LineString,
): ProximityResult {
  const currentPoint = point([loc.lng, loc.lat]);
  const wallLine = lineString(wall.coordinates as [number, number][]);

  // 最近接点を取得
  const nearest = nearestPointOnLine(wallLine, currentPoint, { units: 'meters' });

  // 現在地〜最近接点の距離（メートル）
  const distanceM = distance(currentPoint, nearest, { units: 'meters' });

  // 現在地〜最近接点の絶対方位
  const absoluteBearing = bearing(currentPoint, nearest);
  const normalizedAbsBearing = ((absoluteBearing % 360) + 360) % 360;

  // 艇首基準の相対角度
  const relativeBearing = ((normalizedAbsBearing - loc.heading) + 360) % 360;

  return {
    distanceM,
    directionText: bearingToText(relativeBearing),
    relativeBearing,
    absoluteBearing: normalizedAbsBearing,
  };
}
