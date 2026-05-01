import { registerRootComponent } from 'expo';
import App from './App';

// バックグラウンドタスクをアプリ起動時に登録
import './src/tasks/backgroundLocation';

registerRootComponent(App);
