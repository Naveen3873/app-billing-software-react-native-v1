import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CalendarDays,
  Database,
  FileSpreadsheet,
  History,
  Plus,
  ReceiptText,
  Store,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react-native';
import { BillCard } from '../components/BillCard';
import {
  Card,
  IconBadge,
  IconType,
  ProgressBar,
  SectionTitle,
  StatCard,
} from '../components/ui';
import {
  countUnexported,
  getDaySummary,
  getRecentDays,
  peekNextBillNo,
  sumMoney,
  useBills,
} from '../data/salesStore';
import type { RootStackParamList, ScreenProps } from '../navigation/types';
import {
  APP_DATA_LIMIT_BYTES,
  checkStorage,
  isSimulatingLowStorage,
  setSimulateLowStorage,
  StorageStatus,
} from '../services/storageMonitor';
import { colors, font, gradients, radius, shadow, spacing } from '../theme';
import {
  formatBytes,
  formatINR,
  formatLongDate,
  toDateKey,
  plural,
} from '../utils/format';
import { useNow } from '../utils/useNow';

const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function greeting(d: Date) {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function HomeScreen({ navigation }: ScreenProps<'Home'>) {
  const insets = useSafeAreaInsets();
  const bills = useBills();
  const now = useNow(30000);
  const today = getDaySummary(toDateKey(now), bills);
  const week = getRecentDays(7, now, bills);
  const weekTotal = sumMoney(week.map(d => d.totalSales));
  const maxDay = Math.max(1, ...week.map(d => d.totalSales));
  const unexported = countUnexported(bills);
  const avgBill = today.billCount ? today.totalSales / today.billCount : 0;
  const [storage, setStorage] = useState<StorageStatus | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      checkStorage().then(s => alive && setStorage(s));
      return () => {
        alive = false;
      };
    }, []),
  );

  // Refresh the storage card whenever bills are added or removed.
  const billCount = bills.length;
  useEffect(() => {
    let alive = true;
    checkStorage().then(s => alive && setStorage(s));
    return () => {
      alive = false;
    };
  }, [billCount]);

  const go = (r: keyof RootStackParamList) => navigation.navigate(r as any);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
    >
      {/* ---------- hero */}
      <View style={[styles.hero, { paddingTop: insets.top + spacing.lg }]}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <Store size={22} color={colors.gold} strokeWidth={2.2} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.brand}>KANDHA COVERING</Text>
            <Text style={styles.heroDate}>{formatLongDate(now)}</Text>
          </View>
        </View>
        <Text style={styles.greeting}>{greeting(now)} 👋</Text>
        <Text style={styles.heroLabel}>Today's Total Sales</Text>
        <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>
          {formatINR(today.totalSales)}
        </Text>
        <View style={styles.heroPills}>
          <View style={styles.pill}>
            <ReceiptText size={14} color={colors.white} />
            <Text style={styles.pillText}>
              {plural(today.billCount, 'bill')} today
            </Text>
          </View>
          <View style={styles.pill}>
            <TrendingUp size={14} color={colors.white} />
            <Text style={styles.pillText}>7 days: {formatINR(weekTotal)}</Text>
          </View>
        </View>
      </View>

      <View style={styles.body}>
        {/* ---------- stats */}
        <View style={styles.statsRow}>
          <StatCard
            icon={ReceiptText}
            label="Total Bills Today"
            value={String(today.billCount)}
          />
          <StatCard
            icon={TrendingUp}
            label="Average Bill"
            value={formatINR(avgBill)}
            tint={colors.goldDark}
            bg={colors.goldLight}
          />
          <StatCard
            icon={Database}
            label="Saved Bills"
            value={String(bills.length)}
            tint={colors.info}
            bg={colors.infoLight}
          />
        </View>

        {/* ---------- actions */}
        <Pressable
          testID="btn-new-bill"
          accessibilityRole="button"
          onPress={() => go('NewBill')}
          style={({ pressed }) => [styles.newBill, pressed && styles.pressed]}
        >
          <View style={styles.newBillIcon}>
            <Plus size={26} color={colors.primary} strokeWidth={3} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.newBillTitle}>New Bill</Text>
            <Text style={styles.newBillSub}>
              Next bill no: {peekNextBillNo(now)}
            </Text>
          </View>
        </Pressable>

        <View style={styles.grid}>
          <ActionTile
            icon={CalendarDays}
            title="Daily Sales"
            sub="Sales by date"
            onPress={() => go('DailySales')}
          />
          <ActionTile
            icon={History}
            title="Previous Bills"
            sub="Search & manage"
            onPress={() => go('PreviousBills')}
          />
          <ActionTile
            icon={FileSpreadsheet}
            title="Export to Excel"
            sub={
              !bills.length
                ? 'No bills yet'
                : unexported
                ? `${unexported} not exported`
                : 'All exported'
            }
            onPress={() => go('ExcelExport')}
            tint={colors.goldDark}
            bg={colors.goldLight}
          />
        </View>

        {/* ---------- 7-day chart */}
        <SectionTitle title="Last 7 Days" />
        <Card>
          <View style={styles.chart}>
            {week.map(d => {
              const isToday = d.dateKey === today.dateKey;
              const h = Math.max(4, (d.totalSales / maxDay) * 110);
              const day = new Date(d.dateKey + 'T00:00:00');
              return (
                <Pressable
                  key={d.dateKey}
                  style={styles.barCol}
                  onPress={() =>
                    navigation.navigate('DailySales', { dateKey: d.dateKey })
                  }
                  accessibilityLabel={`${d.dateKey}: ${formatINR(
                    d.totalSales,
                  )}`}
                >
                  <View
                    style={[
                      styles.bar,
                      { height: h },
                      isToday ? styles.barToday : null,
                    ]}
                  />
                  <Text
                    style={[styles.barLabel, isToday && styles.barLabelToday]}
                  >
                    {WEEKDAY[day.getDay()]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* ---------- recent */}
        <SectionTitle
          title="Recent Bills"
          action={bills.length ? 'View all' : undefined}
          onAction={() => go('PreviousBills')}
        />
        {bills.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              No bills yet. Tap “New Bill” to create the first one.
            </Text>
          </Card>
        ) : (
          bills.slice(0, 3).map(b => <BillCard key={b.id} bill={b} />)
        )}

        {/* ---------- storage */}
        <SectionTitle title="Storage" />
        <Pressable
          onLongPress={
            __DEV__
              ? () => {
                  const on = !isSimulatingLowStorage();
                  setSimulateLowStorage(on);
                  Alert.alert(
                    'Debug',
                    on
                      ? 'Simulating low storage.'
                      : 'Low storage simulation off.',
                  );
                  checkStorage().then(setStorage);
                }
              : undefined
          }
        >
          <Card>
            <View style={styles.storageHead}>
              <IconBadge
                icon={storage?.critical ? TriangleAlert : Database}
                color={storage?.critical ? colors.danger : colors.primary}
                bg={storage?.critical ? colors.dangerLight : colors.primarySoft}
                size={40}
              />
              <View style={styles.flex}>
                <Text style={styles.storageTitle}>
                  {storage?.critical
                    ? 'Storage almost full'
                    : 'Bills saved safely on this phone'}
                </Text>
                <Text style={styles.storageSub}>
                  {plural(bills.length, 'bill')} saved · {unexported} not
                  exported
                </Text>
              </View>
            </View>
            {storage ? (
              <>
                <View style={styles.meterRow}>
                  <Text style={styles.meterLabel}>App data</Text>
                  <Text style={styles.meterValue}>
                    {formatBytes(storage.appDataBytes)} of{' '}
                    {formatBytes(APP_DATA_LIMIT_BYTES)}
                  </Text>
                </View>
                <ProgressBar value={storage.appDataUsage} />
                <View style={styles.meterRow}>
                  <Text style={styles.meterLabel}>Phone free space</Text>
                  <Text
                    style={[
                      styles.meterValue,
                      storage.reason === 'phone-full' && {
                        color: colors.danger,
                      },
                    ]}
                  >
                    {formatBytes(storage.freeBytes)} of{' '}
                    {formatBytes(storage.totalBytes)}
                  </Text>
                </View>
                <ProgressBar
                  value={
                    storage.totalBytes
                      ? 1 - storage.freeBytes / storage.totalBytes
                      : 0
                  }
                />
              </>
            ) : (
              <Text style={styles.storageSub}>Checking storage…</Text>
            )}
          </Card>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function ActionTile({
  icon,
  title,
  sub,
  onPress,
  tint,
  bg,
}: {
  icon: IconType;
  title: string;
  sub: string;
  onPress: () => void;
  tint?: string;
  bg?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <IconBadge icon={icon} color={tint} bg={bg} size={44} />
      <Text style={styles.tileTitle}>{title}</Text>
      <Text style={styles.tileSub} numberOfLines={1}>
        {sub}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  screen: { flex: 1, backgroundColor: colors.background },
  hero: {
    backgroundImage: gradients.header,
    paddingHorizontal: spacing.lg,
    paddingBottom: 64,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  } as ViewStyle,
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  brandIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  brand: {
    color: colors.white,
    fontSize: font.large,
    fontWeight: '900',
    letterSpacing: 2,
  },
  heroDate: {
    color: colors.onPrimaryMuted,
    fontSize: font.small,
    fontWeight: '600',
    marginTop: 2,
  },
  greeting: {
    color: colors.white,
    fontSize: font.body,
    fontWeight: '600',
    marginTop: spacing.xl,
  },
  heroLabel: {
    color: colors.onPrimaryMuted,
    fontSize: font.small,
    fontWeight: '700',
    marginTop: spacing.md,
    letterSpacing: 0.5,
  },
  heroAmount: {
    color: colors.white,
    fontSize: 40,
    fontWeight: '900',
    marginTop: 2,
  },
  heroPills: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    flexWrap: 'wrap',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.glass,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  pillText: { color: colors.white, fontSize: font.small, fontWeight: '700' },
  body: { paddingHorizontal: spacing.lg, marginTop: -44 },
  statsRow: { flexDirection: 'row', gap: spacing.sm },
  newBill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundImage: gradients.primaryButton,
    boxShadow: shadow.raised,
  } as ViewStyle,
  newBillIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newBillTitle: {
    color: colors.white,
    fontSize: font.title,
    fontWeight: '900',
  },
  newBillSub: {
    color: colors.onPrimaryMuted,
    fontSize: font.small,
    fontWeight: '600',
    marginTop: 2,
  },
  grid: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 6,
    boxShadow: shadow.card,
  } as ViewStyle,
  tileTitle: {
    fontSize: font.small,
    fontWeight: '800',
    color: colors.text,
    marginTop: 4,
  },
  tileSub: { fontSize: font.tiny, color: colors.textMuted, fontWeight: '600' },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 140,
  },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  bar: { width: 22, borderRadius: 8, backgroundColor: colors.primaryLight },
  barToday: { backgroundImage: gradients.primaryButton } as ViewStyle,
  barLabel: { fontSize: font.tiny, fontWeight: '700', color: colors.textMuted },
  barLabelToday: { color: colors.primary },
  emptyCard: { alignItems: 'center' },
  emptyText: {
    color: colors.textMuted,
    fontSize: font.small,
    textAlign: 'center',
  },
  storageHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  storageTitle: { fontSize: font.body, fontWeight: '800', color: colors.text },
  storageSub: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  meterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    marginBottom: 6,
  },
  meterLabel: {
    fontSize: font.small,
    color: colors.textSoft,
    fontWeight: '700',
  },
  meterValue: {
    fontSize: font.small,
    color: colors.textMuted,
    fontWeight: '600',
  },
});
