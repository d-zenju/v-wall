import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import SailorScreen from './src/screens/SailorScreen';
import AdminScreen from './src/screens/AdminScreen';

export type RootStackParamList = {
  Sailor: undefined;
  Admin: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Sailor">
        <Stack.Screen
          name="Sailor"
          component={SailorScreen}
          options={{ title: 'v-wall', headerShown: false }}
        />
        <Stack.Screen
          name="Admin"
          component={AdminScreen}
          options={{ title: '仮想壁の設定' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
