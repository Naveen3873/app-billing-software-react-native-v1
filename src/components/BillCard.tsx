import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ChevronDown,
  ChevronUp,
  ReceiptText,
  Trash2,
} from 'lucide-react-native';
import type { Bill } from '../data/salesStore';
import { colors, font, radius, shadow, spacing } from '../theme';
import { formatDate, formatINR, formatQty, formatTime } from '../utils/format';
import { Badge, IconBadge } from './ui';

export function BillCard({
  bill,
  onDelete,
  initiallyExpanded = false,
  showDate = true,
}: {
  bill: Bill;
  onDelete?: (bill: Bill) => void;
  initiallyExpanded?: boolean;
  showDate?: boolean;
}) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Bill ${bill.billNo}, ${formatINR(
          bill.totalAmount,
        )}. Tap to ${expanded ? 'hide' : 'show'} items`}
        onPress={() => setExpanded(e => !e)}
        style={({ pressed }) => [styles.header, pressed && { opacity: 0.85 }]}
      >
        <IconBadge icon={ReceiptText} size={42} />
        <View style={styles.middle}>
          <Text style={styles.billNo}>{bill.billNo}</Text>
          <Text style={styles.meta}>
            {showDate ? `${formatDate(bill.createdAt)} · ` : ''}
            {formatTime(bill.createdAt)} · {bill.items.length} item
            {bill.items.length === 1 ? '' : 's'}
          </Text>
          <View style={styles.badgeRow}>
            {bill.exportedAt ? (
              <Badge text="Exported" tone="success" />
            ) : (
              <Badge text="Not exported" tone="warning" />
            )}
          </View>
        </View>
        <View style={styles.right}>
          <Text style={styles.amount}>{formatINR(bill.totalAmount)}</Text>
          <Chevron size={18} color={colors.textMuted} />
        </View>
      </Pressable>
      {expanded && (
        <View style={styles.items}>
          {bill.items.map((i, idx) => (
            <View key={i.id} style={[styles.row, idx > 0 && styles.rowBorder]}>
              <View style={styles.flex}>
                <Text style={styles.itemName}>{i.name}</Text>
                <Text style={styles.itemMeta}>
                  {formatQty(i.quantity)} × {formatINR(i.rate)}
                </Text>
              </View>
              <Text style={styles.itemTotal}>{formatINR(i.total)}</Text>
            </View>
          ))}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Bill Total</Text>
            <Text style={styles.totalValue}>{formatINR(bill.totalAmount)}</Text>
          </View>
          {onDelete && (
            <Pressable
              accessibilityRole="button"
              onPress={() => onDelete(bill)}
              style={({ pressed }) => [
                styles.delete,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Trash2 size={16} color={colors.danger} />
              <Text style={styles.deleteText}>Delete Bill</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    marginBottom: spacing.md,
    boxShadow: shadow.card,
    overflow: 'hidden',
  } as any,
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.md,
  },
  middle: { flex: 1 },
  billNo: { fontSize: font.body, fontWeight: '800', color: colors.text },
  meta: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  badgeRow: { flexDirection: 'row', marginTop: 6 },
  right: { alignItems: 'flex-end', gap: 6 },
  amount: {
    fontSize: font.large,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  items: {
    backgroundColor: '#F8FAFC',
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  itemName: { fontSize: font.body, fontWeight: '600', color: colors.text },
  itemMeta: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  itemTotal: { fontSize: font.body, fontWeight: '700', color: colors.text },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1.5,
    borderTopColor: colors.border,
    borderStyle: 'dashed',
    paddingTop: spacing.sm,
    marginTop: 4,
  },
  totalLabel: { fontSize: font.body, fontWeight: '800', color: colors.text },
  totalValue: { fontSize: font.body, fontWeight: '800', color: colors.primary },
  delete: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.md,
    alignSelf: 'flex-end',
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerLight,
  },
  deleteText: { color: colors.danger, fontWeight: '700', fontSize: font.small },
});
