# v-wall

豊洲・東電堀でブラインドセーラーがヨットレースを安全に行うための仮想壁警告アプリ。

岸壁の手前に仮想的な壁を設定し、GPSで接近を検知すると「右前方20メートル」のように音声とビープ音でリアルタイム通知します。

## 機能

- **仮想壁への接近警告** — 50m / 30m / 10m の段階的警告 + 10m以内は2秒ごと連続通知
- **艇首方位基準の方向案内** — 「右前方」「左後方」など8方位で直感的に伝える
- **GPS＋コンパス融合** — Kalman フィルターで位置を平滑化、速度に応じてコンパスと自動切替
- **GPS精度不良の検知** — タワーマンション群による精度低下を検知して音声警告
- **バックグラウンド動作** — 画面オフ中も監視継続（Android フォアグラウンドサービス）
- **管理者による壁の調整** — 地図上でウェイポイントをタップして仮想壁を編集
- **アクセシビリティ優先UI** — 大きなボタン、VoiceOver/TalkBack 対応、音声が主出力

## スクリーンショット

| セーラー画面 | 管理者画面 |
|---|---|
| 黒背景に大きな開始ボタン。状態・直前の警告をテキスト表示 | 地図上に赤い仮想壁ラインを表示、タップで編集 |

## 警告の仕組み

```
距離 50m 以内 → 「注意、岸壁まで右前方50メートル」（音声のみ）
距離 30m 以内 → 「注意、岸壁まで右前方30メートル」 + ビープ音 1Hz
距離 10m 以内 → 「危険！岸壁まで右前方10メートル」 + ビープ音 3Hz
距離 10m 以内（継続）→ 2秒ごとに距離を読み上げ + ビープ音 5Hz
壁から離れた場合 → 閾値をリセット（次の接近時に再発報）
```

## 技術スタック

| 用途 | ライブラリ |
|---|---|
| フレームワーク | Expo SDK 54 (bare workflow) |
| GPS・バックグラウンド位置 | expo-location + expo-task-manager |
| コンパス | expo-sensors (Magnetometer) |
| TTS | expo-speech |
| ビープ音 | expo-av |
| 地図（管理者UI） | react-native-maps |
| 設定の永続化 | @react-native-async-storage/async-storage |
| ジオメトリ計算 | turf.js |

## ディレクトリ構成

```
src/
  engines/
    LocationEngine.ts       # GPS + コンパス融合・Kalman フィルター
    ProximityCalculator.ts  # 仮想壁への距離・相対角度計算
    AlertEngine.ts          # TTS + ビープ音制御
  data/
    todenBoriWall.geojson   # 東電堀岸壁プリセット座標 ⚠️ 要実地確認
    WallManager.ts          # GeoJSON 管理・AsyncStorage 永続化
  screens/
    SailorScreen.tsx        # ブラインドセーラー向けメイン画面
    AdminScreen.tsx         # 管理者向け仮想壁編集画面
  tasks/
    backgroundLocation.ts   # バックグラウンドGPSタスク
docs/
  design.md                 # 設計仕様書
  brainstorm/               # ブレインストーミング成果物
assets/
  beep.wav                  # 警告ビープ音
```

## セットアップ

### 必要な環境

- Node.js 18 以上
- Android Studio（Android SDK）
- JDK 17

### インストール

```bash
git clone https://github.com/d-zenju/v-wall.git
cd v-wall
npm install
```

### Android 実機でのビルド・起動

```bash
npm run android
```

### APK ビルド（配布用）

```bash
npx eas build --platform android --profile preview
```

生成された APK を Android 端末に転送してインストール。端末側で「提供元不明のアプリ」のインストールを許可してください。

## 使い方

### レース前（管理者）

1. アプリを起動し、画面右下の「⚙」を **5秒長押し** して管理者画面へ
2. 地図をタップしてウェイポイントを追加し、仮想壁ラインを引く
3. 安全マージン（デフォルト 5m）を調整して「保存」

### レース中（セーラー）

1. アプリを起動し「**開始**」ボタンを押す
2. 音声とビープ音で岸壁への接近を通知
3. 「停止」ボタンで終了

> 画面を消しても監視は継続します。通知バーに「v-wall 動作中」と表示されます。

## 仮想壁の座標について

`src/data/todenBoriWall.geojson` の座標は**ダミー値**です。実際の使用前に東電堀の岸壁座標に差し替えてください。

取得方法：
- 国土地理院地図 (maps.gsi.go.jp) でトレース
- Google Earth でポリライン描画 → KML エクスポート → GeoJSON 変換
- 現地でスマホを持って岸壁沿いを歩いて GPS 座標を記録（最も正確）

岸壁の実ラインより約 5m 内側にオフセットした座標をプリセットとしてください。

## ライセンス

MIT
