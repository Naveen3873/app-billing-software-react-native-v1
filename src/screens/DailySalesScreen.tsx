import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import {
  CalendarDays,
  CalendarSearch,
  ReceiptText,
  TrendingUp,
  Package,
} from 'lucide-react-native';
import { BillCard } from '../components/BillCard';
import {
  Card,
  EmptyState,
  IconButton,
  openDatePicker,
  Screen,
  SectionTitle,
  StatCard,
} from '../components/ui';
import { getDaySummary, useBills } from '../data/salesStore';
import type { ScreenProps } from '../navigation/types';
import { colors, font, gradients, radius, spacing } from '../theme';
import {
  formatINR,
  formatLongDate,
  fromDateKey,
  toDateKey,
} from '../utils/format';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function DailySalesScreen({ route }: ScreenProps<'DailySales'>) {
  const bills = useBills();
  const [date, setDate] = useState<Date>(() =>
    route.params?.dateKey ? fromDateKey(route.params.dateKey) : new Date(),
  );
  const key = toDateKey(date);
  const summary = getDaySummary(key, bills);
  const todayKey = toDateKey(new Date());

  // Last 14 days for the date strip (newest first).
  const strip = useMemo(() => {
    const out: { key: string; d: Date; total: number }[] = [];
    const now = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const k = toDateKey(d);
      out.push({ key: k, d, total: getDaySummary(k, bills).totalSales });
    }
    return out;
  }, [bills]);

  return (
    <Screen
      title="Daily Sales"
      subtitle={key === todayKey ? "Today's sales" : formatLongDate(date)}
      right={
        <IconButton
          icon={CalendarSearch}
          label="Pick a date"
          onPress={() =>
            openDatePicker(date, setDate, { maximumDate: new Date() })
          }
          color={colors.white}
          bg={colors.glass}
          size={40}
        />
      }
      overlap={30}
      headerContent={
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.strip}
        >
          {strip.map(s => {
            const sel = s.key === key;
            return (
              <Pressable
                key={s.key}
                onPress={() => setDate(s.d)}
                accessibilityRole="button"
                accessibilityState={{ selected: sel }}
                style={[styles.dayChip, sel && styles.dayChipSel]}
              >
                <Text style={[styles.dayName, sel && styles.dayTextSel]}>
                  {s.key === todayKey ? 'Today' : DAY[s.d.getDay()]}
                </Text>
                <Text style={[styles.dayNum, sel && styles.dayTextSel]}>
                  {s.d.getDate()}
                </Text>
                <View
                  style={[
                    styles.dot,
                    s.total > 0 ? styles.dotOn : null,
                    sel && styles.dotSel,
                  ]}
                />
              </Pressable>
            );
          })}
        </ScrollView>
      }
    >
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>
          Total Sales · {formatLongDate(date)}
        </Text>
        <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
          {formatINR(summary.totalSales)}
        </Text>
      </View>
      <View style={styles.stats}>
        <StatCard
          icon={ReceiptText}
          label="Number of Bills"
          value={String(summary.billCount)}
        />
        <StatCard
          icon={Package}
          label="Items Sold"
          value={String(summary.itemCount)}
          tint={colors.goldDark}
          bg={colors.goldLight}
        />
        <StatCard
          icon={TrendingUp}
          label="Average Bill"
          value={formatINR(
            summary.billCount ? summary.totalSales / summary.billCount : 0,
          )}
          tint={colors.info}
          bg={colors.infoLight}
        />
      </View>

      <SectionTitle title="Bill Details" />
      {summary.billCount === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title="No bills on this date"
            text="Choose another day from the strip above or the calendar."
          />
        </Card>
      ) : (
        summary.bills.map(b => (
          <BillCard
            key={b.id}
            bill={b}
            showDate={false}
            initiallyExpanded={summary.billCount <= 3}
          />
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  strip: { gap: spacing.sm, paddingTop: spacing.lg },
  dayChip: {
    width: 58,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.glass,
    alignItems: 'center',
    gap: 2,
  },
  dayChipSel: { backgroundColor: colors.white },
  dayName: {
    color: colors.onPrimaryMuted,
    fontSize: font.tiny,
    fontWeight: '700',
  },
  dayNum: { color: colors.white, fontSize: font.title, fontWeight: '900' },
  dayTextSel: { color: colors.primary },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'transparent',
    marginTop: 2,
  },
  dotOn: { backgroundColor: colors.gold },
  dotSel: {},
  hero: {
    backgroundImage: gradients.gold,
    borderRadius: radius.lg,
    padding: spacing.lg,
  } as ViewStyle,
  heroLabel: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: font.small,
    fontWeight: '700',
  },
  heroValue: {
    color: colors.white,
    fontSize: 32,
    fontWeight: '900',
    marginTop: 4,
  },
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
});
