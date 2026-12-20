import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FileSpreadsheet, TriangleAlert } from 'lucide-react-native';
import { Button } from '../components/ui';
import { countUnexported, useBills } from '../data/salesStore';
import type { ScreenProps } from '../navigation/types';
import {
  snoozeWarning,
  STORAGE_FULL_MESSAGE,
} from '../services/storageMonitor';
import { colors, font, radius, spacing } from '../theme';
import { formatBytes } from '../utils/format';

const DETAIL: Record<string, string> = {
  'phone-full': 'The phone is almost out of free space.',
  'app-data-full': 'The saved billing data has reached the app storage limit.',
  'save-failed':
    'The last bill could NOT be saved because the phone storage is full. Export and remove old records, then save the bill again.',
  'export-failed':
    'The Excel file could not be saved because there is not enough space. All billing records are still saved. Free some space on the phone (for example old photos or videos), then try again.',
};

export function StorageWarningScreen({
  navigation,
  route,
}: ScreenProps<'StorageWarning'>) {
  const bills = useBills();
  const unexported = countUnexported(bills);
  const { reason, freeBytes } = route.params;

  const cancel = () => {
    snoozeWarning();
    navigation.goBack();
  };

  const generate = () => {
    const routes = navigation.getState().routes;
    const previous = routes[routes.length - 2];
    if (previous?.name === 'ExcelExport') {
      navigation.goBack(); // came from a failed export: return to it with dates kept
    } else {
      navigation.replace('ExcelExport', { fromStorageWarning: true });
    }
  };

  return (
    <View style={styles.backdrop}>
      <View style={styles.box}>
        <View style={styles.iconRing}>
          <View style={styles.icon}>
            <TriangleAlert size={34} color={colors.white} strokeWidth={2.4} />
          </View>
        </View>
        <Text style={styles.message}>{STORAGE_FULL_MESSAGE}</Text>
        {DETAIL[reason] ? (
          <Text style={styles.detail}>{DETAIL[reason]}</Text>
        ) : null}
        <View style={styles.stats}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{bills.length}</Text>
            <Text style={styles.statLabel}>Saved bills</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{unexported}</Text>
            <Text style={styles.statLabel}>Not exported</Text>
          </View>
          {typeof freeBytes === 'number' ? (
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{formatBytes(freeBytes)}</Text>
              <Text style={styles.statLabel}>Free space</Text>
            </View>
          ) : null}
        </View>
        <Button
          title="Generate Excel File"
          icon={FileSpreadsheet}
          variant="danger"
          size="lg"
          onPress={generate}
          style={styles.mt}
        />
        <Button
          title="Cancel"
          variant="ghost"
          onPress={cancel}
          style={styles.mtSm}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.6)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  box: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
  },
  iconRing: {
    alignSelf: 'center',
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: colors.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    fontSize: font.large,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
    lineHeight: 24,
  },
  detail: {
    fontSize: font.small,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.md,
    lineHeight: 19,
  },
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  statBox: {
    flex: 1,
    backgroundColor: colors.divider,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  statValue: { fontSize: font.large, fontWeight: '900', color: colors.text },
  statLabel: {
    fontSize: font.tiny,
    color: colors.textMuted,
    fontWeight: '700',
    marginTop: 2,
  },
  mt: { marginTop: spacing.xl },
  mtSm: { marginTop: spacing.sm },
});
