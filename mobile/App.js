import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { CompareProvider } from './src/context/CompareContext';
import { RealtimeProvider } from './src/context/RealtimeContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { appTheme } from './src/theme/theme';

export default function App() {
  return (
    <SafeAreaProvider>
      <PaperProvider theme={appTheme}>
        <AuthProvider>
          <RealtimeProvider>
            <CompareProvider>
              <StatusBar style="light" />
              <RootNavigator />
            </CompareProvider>
          </RealtimeProvider>
        </AuthProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}
