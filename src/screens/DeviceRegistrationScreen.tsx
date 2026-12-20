import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react-native';
import { Button, Card, Notice } from '../components/ui';
import {
  activate,
  FOREIGN_DEVICE_MESSAGE,
  RegistrationStatus,
  resetRegistration,
} from '../services/deviceRegistration';
import { colors, font, gradients, radius, spacing } from '../theme';

/**
 * Shown instead of the app whenever the installation is not verified.
 * No billing screen is reachable from here.
 */
export function DeviceRegistrationScreen({
  status,
  onRegistered,
  onRecheck,
}: {
  status: Exclude<RegistrationStatus, { state: 'ok' }>;
  onRegistered: () => void;
  onRecheck: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [foreignAfterEntry, setForeignAfterEntry] = useState(false);

  const isForeign = status.state === 'foreign' || foreignAfterEntry;
  const requestCode = status.state === 'error' ? '' : status.requestCode;
  const HeaderIcon =
    isForeign || status.state === 'error' ? ShieldAlert : ShieldCheck;

  const submit = async () => {
    if (!code.trim()) {
      Alert.alert('Activation', 'Paste or type the activation code.');
      return;
    }
    setBusy(true);
    try {
      const result = await activate(code, requestCode);
      if (result === 'valid') {
        onRegistered();
      } else if (result === 'other-device') {
        setForeignAfterEntry(true);
      } else if (result === 'not-configured') {
        Alert.alert(
          'Activation',
          'This build has no activation key. Rebuild the app after running "node tools/activation.js init".',
        );
      } else {
        Alert.alert(
          'Invalid code',
          'This activation code is not valid. Check that it was copied completely.',
        );
      }
    } catch (e: any) {
      Alert.alert('Activation failed', e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  const reset = () =>
    Alert.alert(
      'Register this phone?',
      'This removes the old registration stored in this app on this phone. You will need a new activation code issued for THIS phone by the shop owner.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          onPress: async () => {
            await resetRegistration().catch(() => {});
            setForeignAfterEntry(false);
            setCode('');
            onRecheck();
          },
        },
      ],
    );

  return (
    <ScrollView
      style={styles.screen}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
    >
      <View style={[styles.hero, { paddingTop: insets.top + spacing.xxl }]}>
        <View style={styles.heroIcon}>
          <HeaderIcon size={40} color={colors.gold} strokeWidth={2} />
        </View>
        <Text style={styles.shop}>KANDHA COVERING</Text>
        <Text style={styles.subtitle}>Device Registration</Text>
      </View>

      <View style={styles.body}>
        {status.state === 'error' ? (
          <Card>
            <Notice
              tone="danger"
              icon={ShieldAlert}
              text={`Device verification could not be completed: ${status.message}`}
            />
            <Button
              title="Try Again"
              icon={RefreshCw}
              onPress={onRecheck}
              style={styles.mt}
            />
          </Card>
        ) : isForeign ? (
          <Card>
            <Notice
              tone="danger"
              icon={ShieldAlert}
              text={FOREIGN_DEVICE_MESSAGE}
            />
            <Text style={styles.help}>
              Billing is disabled on this phone. If you are the shop owner and
              want to use this phone, tap below and enter a new activation code
              issued for this phone.
            </Text>
            <Text style={styles.label}>This phone's request code</Text>
            <Text selectable style={styles.code}>
              {requestCode}
            </Text>
            <Button
              title="Register This Phone"
              icon={Smartphone}
              variant="outline"
              onPress={reset}
              style={styles.mt}
            />
          </Card>
        ) : (
          <Card>
            <Text style={styles.stepTitle}>
              1. Send this request code to the shop owner
            </Text>
            <Text selectable style={styles.code}>
              {requestCode}
            </Text>
            <Text style={styles.small}>
              A one-way code made from this phone's app identity. It does not
              reveal any personal or hardware information.
            </Text>
            <Text style={[styles.stepTitle, styles.mt]}>
              2. Paste the activation code you receive
            </Text>
            <View style={styles.inputWrap}>
              <KeyRound size={18} color={colors.textMuted} />
              <TextInput
                value={code}
                onChangeText={setCode}
                placeholder="KC1-…"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                autoCorrect={false}
                multiline
                style={styles.input}
              />
            </View>
            <Button
              title="Activate"
              icon={ShieldCheck}
              size="lg"
              onPress={submit}
              loading={busy}
              style={styles.mt}
            />
          </Card>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  hero: {
    backgroundImage: gradients.header,
    alignItems: 'center',
    paddingBottom: 70,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  } as ViewStyle,
  heroIcon: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  shop: {
    fontSize: 26,
    fontWeight: '900',
    color: colors.white,
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: font.body,
    color: colors.onPrimaryMuted,
    fontWeight: '700',
    marginTop: 4,
  },
  body: { paddingHorizontal: spacing.lg, marginTop: -44 },
  help: {
    fontSize: font.body,
    color: colors.textSoft,
    lineHeight: 22,
    marginVertical: spacing.md,
  },
  label: { fontSize: font.small, color: colors.textMuted, fontWeight: '700' },
  stepTitle: { fontSize: font.body, color: colors.text, fontWeight: '800' },
  code: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 2,
    color: colors.primaryDark,
    textAlign: 'center',
    paddingVertical: spacing.lg,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primaryLight,
    borderStyle: 'dashed',
    marginTop: spacing.sm,
  },
  small: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: spacing.sm,
    lineHeight: 17,
  },
  inputWrap: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: '#F8FAFC',
  },
  input: {
    flex: 1,
    minHeight: 80,
    fontSize: font.body,
    color: colors.text,
    textAlignVertical: 'top',
    padding: 0,
  },
  mt: { marginTop: spacing.lg },
});
