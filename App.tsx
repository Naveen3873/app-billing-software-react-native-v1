/**
 * Kandha Covering – billing app root.
 *
 * Startup order:
 *   1. Verify the device registration. Billing is not reachable until verified.
 *   2. Open the permanent bill storage (SQLite on the phone) and load saved bills.
 *   3. Show the dashboard.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StatusBar,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Store } from 'lucide-react-native';
import { Button } from './src/components/ui';
import { AppNavigator } from './src/navigation/AppNavigator';
import { DeviceRegistrationScreen } from './src/screens/DeviceRegistrationScreen';
import {
  checkRegistration,
  RegistrationStatus,
} from './src/services/deviceRegistration';
import { openBillStorage } from './src/services/billStorage';
import { isLoaded } from './src/data/salesStore';
import { colors, gradients } from './src/theme';

type Boot =
  | { phase: 'checking' }
  | {
      phase: 'registration';
      status: Exclude<RegistrationStatus, { state: 'ok' }>;
    }
  | { phase: 'storage-error'; message: string }
  | { phase: 'ready' };

export default function App() {
  const [boot, setBoot] = useState<Boot>({ phase: 'checking' });

  const start = useCallback(async () => {
    setBoot({ phase: 'checking' });
    const s = await checkRegistration();
    if (s.state !== 'ok') {
      setBoot({ phase: 'registration', status: s });
      return;
    }
    try {
      if (!isLoaded()) {
        await openBillStorage();
      }
      setBoot({ phase: 'ready' });
    } catch (e: any) {
      setBoot({ phase: 'storage-error', message: e?.message ?? String(e) });
    }
  }, []);

  useEffect(() => {
    start();
  }, [start]);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <View style={styles.root}>
        {boot.phase === 'checking' ? (
          <Splash text="Loading…" />
        ) : boot.phase === 'ready' ? (
          <AppNavigator />
        ) : boot.phase === 'registration' ? (
          <DeviceRegistrationScreen
            status={boot.status}
            onRegistered={start}
            onRecheck={start}
          />
        ) : (
          <Splash text={`Saved bills could not be opened: ${boot.message}`}>
            <Button
              title="Try Again"
              variant="gold"
              onPress={start}
              style={styles.retry}
            />
          </Splash>
        )}
      </View>
    </SafeAreaProvider>
  );
}

function Splash({
  text,
  children,
}: {
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.splash}>
      <View style={styles.logo}>
        <Store size={44} color={colors.gold} strokeWidth={2} />
      </View>
      <Text style={styles.brand}>KANDHA COVERING</Text>
      {children ? null : (
        <ActivityIndicator color={colors.white} style={styles.spinner} />
      )}
      <Text style={styles.loading}>{text}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundImage: gradients.header,
  } as ViewStyle,
  logo: {
    width: 88,
    height: 88,
    borderRadius: 28,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  brand: {
    color: colors.white,
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 2,
  },
  spinner: { marginTop: 28 },
  loading: {
    marginTop: 12,
    color: colors.onPrimaryMuted,
    fontWeight: '600',
    textAlign: 'center',
  },
  retry: { marginTop: 24, minWidth: 180 },
});
