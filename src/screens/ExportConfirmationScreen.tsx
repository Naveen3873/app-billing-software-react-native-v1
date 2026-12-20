import React, { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import {
  CircleCheck,
  FolderOpen,
  Share2,
  Trash2,
  Archive,
} from 'lucide-react-native';
import { Button, Card, InfoRow, Notice, Screen } from '../components/ui';
import Native from '../native/NativeKandha';
import type { ScreenProps } from '../navigation/types';
import { XLSX_MIME } from '../services/excelBuilder';
import {
  keepExportedRecords,
  removeExportedRecords,
} from '../services/exportService';
import { colors, font, spacing } from '../theme';
import { formatDateKey, formatINR, plural } from '../utils/format';

export const EXPORT_SUCCESS_QUESTION =
  'Excel file generated successfully. Do you want to remove the exported billing records from the phone storage?';

export function ExportConfirmationScreen({
  navigation,
  route,
}: ScreenProps<'ExportConfirmation'>) {
  const { outcome } = route.params;
  const [busy, setBusy] = useState(false);
  const [decided, setDecided] = useState<null | 'kept' | 'removed'>(null);
  const decidedRef = useRef(false);

  // Leaving without choosing (e.g. Android back button) = "No, Keep Records".
  useEffect(
    () =>
      navigation.addListener('beforeRemove', () => {
        if (!decidedRef.current) {
          decidedRef.current = true;
          keepExportedRecords(outcome);
        }
      }),
    [navigation, outcome],
  );

  const finish = () => navigation.popToTop();

  const keep = async () => {
    decidedRef.current = true;
    await keepExportedRecords(outcome);
    setDecided('kept');
    Alert.alert(
      'Records kept',
      'All billing records are still saved on the phone.',
      [{ text: 'OK', onPress: finish }],
    );
  };

  const remove = () => {
    Alert.alert(
      'Remove exported records?',
      `${plural(outcome.billCount, 'bill')} from ${formatDateKey(
        outcome.fromKey,
      )} to ${formatDateKey(
        outcome.toKey,
      )} will be permanently removed from the phone. Bills outside this date range are not affected.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Remove',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            const result = await removeExportedRecords(outcome);
            setBusy(false);
            if (result.ok) {
              decidedRef.current = true;
              setDecided('removed');
              Alert.alert('Done', 'Exported records removed successfully.', [
                { text: 'OK', onPress: finish },
              ]);
            } else {
              Alert.alert('Records not removed', result.message);
            }
          },
        },
      ],
    );
  };

  const open = () =>
    Native.openDocument(outcome.uri, XLSX_MIME).catch((e: any) =>
      Alert.alert(
        'Cannot open file',
        e?.message ?? 'No app available to open Excel files.',
      ),
    );
  const share = () =>
    Native.shareDocument(outcome.uri, XLSX_MIME).catch((e: any) =>
      Alert.alert('Cannot share file', e?.message ?? 'Sharing failed.'),
    );

  return (
    <Screen
      title="Export Complete"
      back={false}
      overlap={60}
      headerContent={<View style={styles.headerSpace} />}
    >
      <Card style={styles.success}>
        <View style={styles.successIcon}>
          <CircleCheck size={44} color={colors.white} strokeWidth={2.4} />
        </View>
        <Text style={styles.successTitle}>Excel file saved</Text>
        <Text style={styles.successSub}>{outcome.fileName}</Text>
      </Card>

      <Card style={styles.mt}>
        <InfoRow label="Saved to" value={outcome.location} />
        <InfoRow
          label="Date range"
          value={`${formatDateKey(outcome.fromKey)} to ${formatDateKey(
            outcome.toKey,
          )}`}
        />
        <InfoRow label="Bills exported" value={String(outcome.billCount)} />
        <InfoRow
          label="Total sales"
          value={formatINR(outcome.totalAmount)}
          bold
        />
        <View style={styles.fileButtons}>
          <Button
            title="Open"
            icon={FolderOpen}
            variant="outline"
            onPress={open}
            style={styles.flex}
          />
          <View style={styles.gap} />
          <Button
            title="Share"
            icon={Share2}
            variant="outline"
            onPress={share}
            style={styles.flex}
          />
        </View>
      </Card>

      {decided === null ? (
        <Card style={styles.mt}>
          <Text style={styles.question}>{EXPORT_SUCCESS_QUESTION}</Text>
          <Text style={styles.questionSub}>
            Removing frees up space. The bills stay in your Excel file.
          </Text>
          <Button
            title="Yes, Remove Records"
            icon={Trash2}
            variant="danger"
            onPress={remove}
            loading={busy}
            style={styles.mtMd}
            testID="btn-remove-records"
          />
          <Button
            title="No, Keep Records"
            icon={Archive}
            variant="secondary"
            onPress={keep}
            style={styles.mtSm}
          />
        </Card>
      ) : (
        <Notice
          tone="success"
          icon={CircleCheck}
          style={styles.mt}
          text={
            decided === 'removed'
              ? 'Exported records removed successfully.'
              : 'All records are kept on the phone.'
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { width: spacing.md },
  mt: { marginTop: spacing.lg },
  mtMd: { marginTop: spacing.lg },
  mtSm: { marginTop: spacing.md },
  headerSpace: { height: spacing.md },
  success: { alignItems: 'center', paddingVertical: spacing.xl },
  successIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primaryMid,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 8px 20px rgba(5, 150, 105, 0.35)',
  } as any,
  successTitle: {
    fontSize: font.title,
    fontWeight: '900',
    color: colors.text,
    marginTop: spacing.lg,
  },
  successSub: {
    fontSize: font.small,
    color: colors.textMuted,
    marginTop: 4,
    textAlign: 'center',
  },
  fileButtons: { flexDirection: 'row', marginTop: spacing.md },
  question: {
    fontSize: font.large,
    fontWeight: '800',
    color: colors.text,
    lineHeight: 24,
  },
  questionSub: {
    fontSize: font.small,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
});
