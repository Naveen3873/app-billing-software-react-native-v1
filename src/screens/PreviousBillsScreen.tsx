import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Calendar, CalendarX, History, Search, X } from 'lucide-react-native';
import { BillCard } from '../components/BillCard';
import {
  Chip,
  EmptyState,
  GradientHeader,
  IconButton,
  openDatePicker,
  styles as ui,
} from '../components/ui';
import {
  Bill,
  deleteBill,
  searchBills,
  sumMoney,
  useBills,
} from '../data/salesStore';
import type { ScreenProps } from '../navigation/types';
import { colors, font, radius, shadow, spacing } from '../theme';
import {
  formatDate,
  formatDateTime,
  formatINR,
  toDateKey,
  plural,
} from '../utils/format';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function PreviousBillsScreen(_: ScreenProps<'PreviousBills'>) {
  const insets = useSafeAreaInsets();
  const bills = useBills();
  const [text, setText] = useState('');
  const [date, setDate] = useState<Date | null>(null);

  const results = useMemo(
    () => searchBills({ text, dateKey: date ? toDateKey(date) : null }, bills),
    [bills, text, date],
  );

  const confirmDelete = (bill: Bill) => {
    Alert.alert(
      'Delete bill?',
      `Bill ${bill.billNo}\n${formatDateTime(
        bill.createdAt,
      )}\nAmount: ${formatINR(
        bill.totalAmount,
      )}\n\nThis bill will be permanently deleted from the phone.${
        bill.exportedAt ? '' : ' It has NOT been exported to Excel.'
      }`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteBill(bill.id);
              Alert.alert('Deleted', `Bill ${bill.billNo} was deleted.`);
            } catch (e: any) {
              Alert.alert('Not deleted', e?.message ?? String(e));
            }
          },
        },
      ],
    );
  };

  return (
    <View style={ui.screen}>
      <GradientHeader
        title="Previous Bills"
        subtitle={`${plural(bills.length, 'bill')} saved on this phone`}
        extraBottom={30}
      />
      <View style={styles.searchWrap}>
        <View style={styles.search}>
          <Search size={20} color={colors.textMuted} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Search bill number or item"
            placeholderTextColor="#94A3B8"
            autoCorrect={false}
            style={styles.searchInput}
          />
          {text ? (
            <IconButton
              icon={X}
              label="Clear search"
              onPress={() => setText('')}
              size={28}
            />
          ) : null}
        </View>
        <View style={styles.filters}>
          <Chip
            label="All dates"
            selected={!date}
            onPress={() => setDate(null)}
          />
          <Chip
            label={date ? formatDate(date) : 'Pick date'}
            icon={Calendar}
            selected={!!date}
            onPress={() =>
              openDatePicker(date ?? new Date(), setDate, {
                maximumDate: new Date(),
              })
            }
          />
          <View style={ui.flex} />
          <Text style={styles.count}>
            {results.length} ·{' '}
            {formatINR(sumMoney(results.map(b => b.totalAmount)))}
          </Text>
        </View>
      </View>
      <FlatList
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + spacing.xxl },
        ]}
        keyboardShouldPersistTaps="handled"
        data={results}
        keyExtractor={b => b.id}
        renderItem={({ item }) => (
          <BillCard bill={item} onDelete={confirmDelete} />
        )}
        ListEmptyComponent={
          bills.length ? (
            <EmptyState
              icon={CalendarX}
              title="No matching bills"
              text="Try another bill number, item name or date."
            />
          ) : (
            <EmptyState
              icon={History}
              title="No bills yet"
              text="Saved bills will appear here."
            />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  searchWrap: { paddingHorizontal: spacing.lg, marginTop: -30 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    minHeight: 56,
    boxShadow: shadow.card,
  } as any,
  searchInput: { flex: 1, fontSize: font.body, color: colors.text },
  filters: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  count: { color: colors.textMuted, fontWeight: '700', fontSize: font.small },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
});
