# v-wall: ブラインドセーラー向け仮想壁警告アプリ 設計ドキュメント

## 概要

豊洲・東電堀でブラインドセーラーがヨットレースを行うにあたり、岸壁への衝突リスクを音声でリアルタイム警告するアプリ。GPSと磁気コンパスを融合して艇の現在地と進行方向を取得し、仮想壁（岸壁より数メートル手前に設定したGeoJSONライン）への接近を検知。TTS音声＋ビープ音で艇基準の方向と距離をブラインドセーラーに通知する。

## 設計方針

| 項目 | 決定内容 |
|---|---|
| プラットフォーム | React Native (Expo bare workflow) / Android / APK 直配布 |
| 対象ユーザー | ブラインドセーラー本人（5〜20名）+ 運営管理者 |
| 警告モダリティ | TTS 音声 + 距離連動ビープ音の組み合わせ |
| 方向表現 | 艇首方位基準の相対角度（「右前方」「左後方」など8方位） |
| 艇首方位取得 | 速度>0.5kt → GPS軌跡、速度<0.5kt → 磁気コンパス、中間は重み付きブレンド |
| 仮想壁定義 | 東電堀プリセット（GeoJSON）+ 管理者が地図上で微調整可能 |
| 警告閾値 | 50m（音声のみ）/ 30m（音声＋1Hzビープ）/ 10m（音声＋3Hzビープ）/ 10m以内（2秒ごと連続） |

## 技術スタック

| 用途 | ライブラリ |
|---|---|
| フレームワーク | Expo SDK 54 (bare workflow) |
| GPS・バックグラウンド位置 | expo-location + expo-task-manager |
| コンパス | expo-sensors (Magnetometer) |
| TTS | expo-speech |
| 音声（ビープ） | expo-av |
| 地図（管理者UI） | react-native-maps |
| ローカル永続化 | @react-native-async-storage/async-storage |
| ジオメトリ計算 | turf.js (@turf/nearest-point-on-line, @turf/bearing, @turf/distance) |

## アーキテクチャ

```
センサー層
  ├── GPS (FusedLocationProvider / expo-location)
  └── コンパス (Magnetometer / expo-sensors)
          ↓ Kalman フィルター + 速度ベース方位決定
          ↓
  LocationEngine (src/engines/LocationEngine.ts)
          ↓ SailorLocation { lat, lng, heading, speed, gpsAccuracy }
          ↓
  ProximityCalculator (src/engines/ProximityCalculator.ts)
    ← 仮想壁 GeoJSON (src/data/todenBoriWall.geojson)
    ← WallManager (src/data/WallManager.ts)
          ↓ { distanceM, directionText, relativeBearing }
          ↓
  AlertEngine (src/engines/AlertEngine.ts)
    ├── expo-speech (TTS 音声)
    └── expo-av (ビープ音)

バックグラウンド動作
  └── backgroundLocation.ts (expo-task-manager)
        └── Android フォアグラウンドサービス

画面
  ├── SailorScreen.tsx  ブラインドセーラー向け（アクセシビリティ優先）
  └── AdminScreen.tsx   管理者向け仮想壁編集
```

## コアロジック詳細

### GPS精度対策（Kalman フィルター）
東電堀周辺はタワーマンション群によるGPSマルチパス問題が発生する可能性がある。

- Android の `FusedLocationProvider` をベースとして使用
- 上位の1次元 Kalman フィルターを緯度・経度それぞれに適用
  - プロセスノイズ Q=0.001
  - 観測ノイズ R = max(accuracy², 15)（GPS精度に応じて動的調整）
- GPS精度 > 20m の場合は警告音声を発報し、アラートを抑制

### 艇首方位の決定

```
速度 >= 0.8 kt → GPS軌跡方位（移動方向）
速度 <= 0.3 kt → 磁気コンパス（FRP艇なので金属干渉は軽微）
0.3 〜 0.8 kt  → 重み付き線形ブレンド
```

### 相対方位計算

```
absoluteBearing = bearing(現在地, 仮想壁最近接点)
relativeBearing = (absoluteBearing - sailorHeading + 360) % 360
```

| relativeBearing | テキスト |
|---|---|
| 337.5°〜22.5° | 正面 |
| 22.5°〜67.5° | 右前方 |
| 67.5°〜112.5° | 右 |
| 112.5°〜157.5° | 右後方 |
| 157.5°〜202.5° | 真後ろ |
| 202.5°〜247.5° | 左後方 |
| 247.5°〜292.5° | 左 |
| 292.5°〜337.5° | 左前方 |

## 仮想壁の座標確定（要実地作業）

`src/data/todenBoriWall.geojson` の座標は現在ダミー値。以下いずれかで取得：

1. **国土地理院地図** (maps.gsi.go.jp) で岸壁をトレース
2. **Google Earth** でポリライン描画 → KML エクスポート → GeoJSON 変換
3. **現地でスマホ GPS を使って岸壁沿いを歩き座標を記録**（最も正確）

岸壁より約 5m 内側にオフセットした座標をプリセットとする。

## 検証計画

### 陸上テスト
- ProximityCalculator: 既知の座標ペアで距離・角度が正しく計算されるか
- AlertEngine: 各閾値で正しい音声テキストが生成されるか
- バックグラウンド動作: 画面オフ時も警告音が鳴るか

### 実地試験（東電堀）
- GPS精度の確認と精度不良通知の動作検証
- 岸壁への接近時の警告タイミング・方向精度の確認
- 風音環境下でのビープ音・TTS音量の適切さ確認
- フィードバックを元に閾値・Kalman フィルターパラメータを調整

## 既知リスクと対策

| リスク | 対策 |
|---|---|
| タワーマンション群によるGPS精度低下 | Kalman フィルター + 精度不良時の警告 + 実地テストでパラメータ調整 |
| 低速・静止時のGPS方位不安定 | 0.5kt 閾値でコンパス切替 |
| ビープ音がバックグラウンドで鳴らない | expo-task-manager + フォアグラウンドサービスで対応 |
| 仮想壁座標の精度 | 現地 GPS トレースで取得、実地試験で確認 |
| iOS 非対応 | 当面 Android のみ。後日 TestFlight で iOS 対応も検討 |
