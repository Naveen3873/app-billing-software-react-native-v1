import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  FileSpreadsheet,
  Info,
  ReceiptText,
  TriangleAlert,
} from 'lucide-react-native';
import {
  Button,
  Card,
  Chip,
  DateField,
  IconBadge,
  InfoRow,
  Notice,
  Screen,
  SectionTitle,
} from '../components/ui';
import {
  countUnexported,
  getBillsInRange,
  getEarliestDateKey,
  sumMoney,
  useBills,
} from '../data/salesStore';
import type { ScreenProps } from '../navigation/types';
import { exportFileName } from '../services/excelBuilder';
import { exportSalesToExcel } from '../services/exportService';
import { checkStorage } from '../services/storageMonitor';
import { colors, font, spacing } from '../theme';
import {
  formatDate,
  formatINR,
  fromDateKey,
  toDateKey,
  plural,
} from '../utils/format';

type Preset = 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom';

export function ExcelExportScreen({
  navigation,
  route,
}: ScreenProps<'ExcelExport'>) {
  const bills = useBills();
  const startAll = () => {
    const k = getEarliestDateKey(bills, true) ?? getEarliestDateKey(bills);
    return k ? fromDateKey(k) : new Date();
  };
  const [preset, setPreset] = useState<Preset>(
    route.params?.fromStorageWarning ? 'all' : 'all',
  );
  const [from, setFrom] = useState<Date>(startAll);
  const [to, setTo] = useState<Date>(() => new Date());
  const [busy, setBusy] = useState(false);

  const applyPreset = (p: Preset) => {
    const now = new Date();
    const day = (offset: number) =>
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    setPreset(p);
    if (p === 'today') {
      setFrom(day(0));
      setTo(day(0));
    } else if (p === 'yesterday') {
      setFrom(day(1));
      setTo(day(1));
    } else if (p === 'week') {
      setFrom(day(6));
      setTo(day(0));
    } else if (p === 'month') {
      setFrom(new Date(now.getFullYear(), now.getMonth(), 1));
      setTo(day(0));
    } else if (p === 'all') {
      const k = getEarliestDateKey(bills);
      setFrom(k ? fromDateKey(k) : day(0));
      setTo(day(0));
    }
  };

  const fromKey = toDateKey(from);
  const toKey = toDateKey(to);
  const invalidRange = fromKey > toKey;
  const selected = invalidRange ? [] : getBillsInRange(fromKey, toKey, bills);
  const total = sumMoney(selected.map(b => b.totalAmount));
  const notExported = countUnexported(selected);

  const generate = async () => {
    if (invalidRange) {
      Alert.alert('Check dates', '"From Date" must be on or before "To Date".');
      return;
    }
    if (!selected.length) {
      Alert.alert(
        'Nothing to export',
        'There are no bills between the selected dates.',
      );
      return;
    }
    setBusy(true);
    try {
      const outcome = await exportSalesToExcel(fromKey, toKey);
      if (outcome.ok) {
        navigation.replace('ExportConfirmation', { outcome });
        return;
      }
      if (outcome.code === 'ENOSPC') {
        const s = await checkStorage();
        navigation.navigate('StorageWarning', {
          reason: 'export-failed',
          freeBytes: s?.freeBytes,
        });
        return;
      }
      Alert.alert(
        outcome.code === 'CANCELLED' ? 'Export cancelled' : 'Export failed',
        `${outcome.message}${
          outcome.code === 'CANCELLED'
            ? ''
            : '\n\nNo billing records were removed.'
        }`,
      );
    } finally {
      setBusy(false);
    }
  };

  const presets: [Preset, string][] = [
    ['all', 'All saved'],
    ['today', 'Today'],
    ['yesterday', 'Yesterday'],
    ['week', 'Last 7 days'],
    ['month', 'This month'],
  ];

  return (
    <Screen
      title="Export to Excel"
      subtitle={`${plural(bills.length, 'bill')} saved · ${countUnexported(
        bills,
      )} not exported`}
      overlap={30}
      footer={
        <Button
          title="Generate Excel File"
          icon={FileSpreadsheet}
          size="lg"
          onPress={generate}
          loading={busy}
          disabled={!selected.length || invalidRange}
        />
      }
    >
      {route.params?.fromStorageWarning && (
        <Notice
          tone="danger"
          icon={TriangleAlert}
          text="Storage is full. Export your sales records now, then remove the exported records to free up space."
          style={styles.mb}
        />
      )}
      <Card>
        <Text style={styles.cardTitle}>Date Range</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {presets.map(([p, label]) => (
            <Chip
              key={p}
              label={label}
              selected={preset === p}
              onPress={() => applyPreset(p)}
            />
          ))}
        </ScrollView>
        <View style={styles.row}>
          <DateField
            label="From Date"
            value={from}
            onChange={d => {
              setPreset('custom');
              setFrom(d);
            }}
            maximumDate={new Date()}
            style={styles.flex}
          />
          <View style={styles.gap} />
          <DateField
            label="To Date"
            value={to}
            onChange={d => {
              setPreset('custom');
              setTo(d);
            }}
            maximumDate={new Date()}
            style={styles.flex}
          />
        </View>
        {invalidRange && (
          <Text style={styles.error}>
            "From Date" must be on or before "To Date".
          </Text>
        )}
      </Card>

      <SectionTitle title="Summary" />
      <Card>
        <View style={styles.summaryHead}>
          <IconBadge icon={ReceiptText} size={48} />
          <View style={styles.flex}>
            <Text style={styles.summaryTotal}>{formatINR(total)}</Text>
            <Text style={styles.summarySub}>
              {plural(selected.length, 'bill')} · {formatDate(from)} to{' '}
              {formatDate(to)}
            </Text>
          </View>
        </View>
        <InfoRow label="Not exported before" value={String(notExported)} />
        <InfoRow label="File name" value={exportFileName()} />
      </Card>

      <Notice
        tone="info"
        icon={Info}
        style={styles.mt}
        text="You will choose where to save the file (for example Downloads). After saving, you can remove the exported bills from the phone or keep them. Nothing is removed unless the file is saved and you confirm."
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', marginTop: spacing.md },
  gap: { width: spacing.md },
  mb: { marginBottom: spacing.md },
  mt: { marginTop: spacing.lg },
  cardTitle: {
    fontSize: font.large,
    fontWeight: '800',
    color: colors.text,
    marginBottom: spacing.md,
  },
  chips: { gap: spacing.sm },
  error: { color: colors.danger, fontWeight: '700', fontSize: font.small },
  summaryHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  summaryTotal: { fontSize: 26, fontWeight: '900', color: colors.primaryDark },
  summarySub: {
    fontSize: font.small,
    color: colors.textMuted,
    fontWeight: '600',
  },
});
