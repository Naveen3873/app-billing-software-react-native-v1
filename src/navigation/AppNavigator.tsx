import React, { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { RootStackParamList } from './types';
import { HomeScreen } from '../screens/HomeScreen';
import { NewBillScreen } from '../screens/NewBillScreen';
import { DailySalesScreen } from '../screens/DailySalesScreen';
import { PreviousBillsScreen } from '../screens/PreviousBillsScreen';
import { ExcelExportScreen } from '../screens/ExcelExportScreen';
import { StorageWarningScreen } from '../screens/StorageWarningScreen';
import { ExportConfirmationScreen } from '../screens/ExportConfirmationScreen';
import {
  CHECK_INTERVAL_MS,
  checkStorage,
  isSnoozed,
} from '../services/storageMonitor';
import { colors } from '../theme';

const Stack = createNativeStackNavigator<RootStackParamList>();
export const navigationRef = createNavigationContainerRef<RootStackParamList>();

/** Routes during which the automatic storage warning must not interrupt. */
const QUIET_ROUTES = new Set<keyof RootStackParamList>([
  'StorageWarning',
  'ExcelExport',
  'ExportConfirmation',
]);

function useStorageWatcher() {
  const checking = useRef(false);
  useEffect(() => {
    const run = async () => {
      if (checking.current || !navigationRef.isReady()) {
        return;
      }
      checking.current = true;
      try {
        const status = await checkStorage();
        const route = navigationRef.getCurrentRoute()?.name as
          | keyof RootStackParamList
          | undefined;
        if (
          status?.critical &&
          !isSnoozed() &&
          route &&
          !QUIET_ROUTES.has(route)
        ) {
          navigationRef.navigate('StorageWarning', {
            reason: status.reason ?? 'phone-full',
            freeBytes: status.freeBytes,
          });
        }
      } finally {
        checking.current = false;
      }
    };
    const first = setTimeout(run, 1500);
    const timer = setInterval(run, CHECK_INTERVAL_MS);
    const sub = AppState.addEventListener(
      'change',
      s => s === 'active' && run(),
    );
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      sub.remove();
    };
  }, []);
}

export function AppNavigator() {
  useStorageWatcher();
  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{ headerShown: false, title: 'Kandha Covering' }}
        />
        <Stack.Screen
          name="NewBill"
          component={NewBillScreen}
          options={{ title: 'New Bill' }}
        />
        <Stack.Screen
          name="DailySales"
          component={DailySalesScreen}
          options={{ title: 'Daily Sales' }}
        />
        <Stack.Screen
          name="PreviousBills"
          component={PreviousBillsScreen}
          options={{ title: 'Previous Bills' }}
        />
        <Stack.Screen
          name="ExcelExport"
          component={ExcelExportScreen}
          options={{ title: 'Export to Excel' }}
        />
        <Stack.Screen
          name="ExportConfirmation"
          component={ExportConfirmationScreen}
          options={{
            title: 'Export Complete',
            headerBackVisible: false,
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="StorageWarning"
          component={StorageWarningScreen}
          options={{
            presentation: 'transparentModal',
            headerShown: false,
            animation: 'fade',
          }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
