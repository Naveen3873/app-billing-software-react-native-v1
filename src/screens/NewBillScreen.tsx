import React, { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TextInputInstance, View } from 'react-native';
import {
  Clock,
  Package,
  Plus,
  Save,
  ShoppingBag,
  Trash2,
} from 'lucide-react-native';
import {
  Button,
  Card,
  EmptyState,
  Field,
  IconButton,
  QtyStepper,
  Screen,
  SectionTitle,
} from '../components/ui';
import {
  addBill,
  BillItem,
  BillValidationError,
  getDaySummary,
  lineTotal,
  makeItem,
  peekNextBillNo,
  StorageFullError,
  sumMoney,
  useBills,
  validateItem,
} from '../data/salesStore';
import type { ScreenProps } from '../navigation/types';
import { checkStorage } from '../services/storageMonitor';
import { colors, font, radius, spacing } from '../theme';
import {
  formatDateTime,
  formatINR,
  formatQty,
  parseAmount,
  toDateKey,
  plural,
} from '../utils/format';
import { useNow } from '../utils/useNow';

export function NewBillScreen({ navigation }: ScreenProps<'NewBill'>) {
  const bills = useBills();
  const now = useNow(15000);
  const today = getDaySummary(toDateKey(now), bills);

  const [items, setItems] = useState<BillItem[]>([]);
  const [name, setName] = useState('');
  const [qtyText, setQtyText] = useState('1');
  const [rateText, setRateText] = useState('');
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<TextInputInstance>(null);
  const rateRef = useRef<TextInputInstance>(null);

  const qty = parseAmount(qtyText);
  const rate = parseAmount(rateText);
  const pendingTotal = qty !== null && rate !== null ? lineTotal(qty, rate) : 0;
  const billTotal = sumMoney(items.map(i => i.total));
  const hasPendingInput = name.trim() !== '' || rateText.trim() !== '';

  const pendingError = (): string | null =>
    validateItem({ name, quantity: qty ?? NaN, rate: rate ?? NaN });

  const clearEntry = () => {
    setName('');
    setQtyText('1');
    setRateText('');
    nameRef.current?.focus();
  };

  const addItem = () => {
    const error = pendingError();
    if (error) {
      Alert.alert('Check item', error);
      return;
    }
    setItems(prev => [
      ...prev,
      makeItem({ name, quantity: qty as number, rate: rate as number }),
    ]);
    clearEntry();
  };

  const removeItem = (id: string) =>
    setItems(prev => prev.filter(i => i.id !== id));

  const doSave = async (list: BillItem[]) => {
    setSaving(true);
    try {
      const bill = await addBill(list);
      setItems([]);
      setName('');
      setQtyText('1');
      setRateText('');
      Alert.alert(
        'Bill saved ✓',
        `${bill.billNo}\nTotal: ${formatINR(bill.totalAmount)}`,
        [
          { text: 'Home', onPress: () => navigation.navigate('Home') },
          {
            text: 'Next Bill',
            style: 'cancel',
            onPress: () => nameRef.current?.focus(),
          },
        ],
      );
      // A bill was just added: re-check storage in the background.
      checkStorage().then(s => {
        if (s?.critical) {
          navigation.navigate('StorageWarning', {
            reason: s.reason ?? 'phone-full',
            freeBytes: s.freeBytes,
          });
        }
      });
    } catch (e: any) {
      if (e instanceof StorageFullError) {
        const s = await checkStorage();
        navigation.navigate('StorageWarning', {
          reason: 'save-failed',
          freeBytes: s?.freeBytes,
        });
      } else {
        Alert.alert(
          'Cannot save bill',
          e instanceof BillValidationError
            ? e.message
            : String(e?.message ?? e),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const saveBill = () => {
    if (hasPendingInput) {
      const error = pendingError();
      if (error) {
        Alert.alert(
          'Item not added',
          `The item you are typing has not been added yet: ${error}\n\nFix it and tap "Add Item", or clear the fields.`,
        );
        return;
      }
      const pending = makeItem({
        name,
        quantity: qty as number,
        rate: rate as number,
      });
      Alert.alert(
        'Add typed item?',
        `"${pending.name}" (${formatINR(
          pending.total,
        )}) has not been added to the bill.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Save Without It',
            onPress: () =>
              items.length
                ? doSave(items)
                : Alert.alert(
                    'Cannot save bill',
                    'Add at least one item to the bill.',
                  ),
          },
          { text: 'Add & Save', onPress: () => doSave([...items, pending]) },
        ],
      );
      return;
    }
    doSave(items);
  };

  return (
    <Screen
      title="New Bill"
      subtitle={`${peekNextBillNo(now)}  ·  ${formatDateTime(now)}`}
      overlap={36}
      headerContent={
        <View style={styles.todayRow}>
          <Text style={styles.todayText}>
            Today {formatINR(today.totalSales)}
          </Text>
          <Text style={styles.todayText}>
            {plural(today.billCount, 'bill')}
          </Text>
        </View>
      }
      footer={
        <View style={styles.footerRow}>
          <View style={styles.flex}>
            <Text style={styles.footerLabel}>
              Bill Total · {items.length} item{items.length === 1 ? '' : 's'}
            </Text>
            <Text
              style={styles.footerTotal}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatINR(billTotal)}
            </Text>
          </View>
          <Button
            title="Save Bill"
            icon={Save}
            size="lg"
            onPress={saveBill}
            loading={saving}
            disabled={items.length === 0 && !hasPendingInput}
            style={styles.saveBtn}
          />
        </View>
      }
    >
      <Card>
        <Text style={styles.cardTitle}>Add Item</Text>
        <Field
          label="Item Name"
          icon={Package}
          ref={nameRef}
          value={name}
          onChangeText={setName}
          placeholder="Enter item name"
          returnKeyType="next"
          onSubmitEditing={() => rateRef.current?.focus()}
          submitBehavior="submit"
          autoCapitalize="words"
          maxLength={60}
        />
        <View style={styles.row}>
          <QtyStepper
            label="Quantity"
            value={qtyText}
            onChange={setQtyText}
            containerStyle={styles.flex}
          />
          <View style={styles.gap} />
          <Field
            label="Rate"
            prefix="₹"
            ref={rateRef}
            value={rateText}
            onChangeText={setRateText}
            keyboardType="decimal-pad"
            placeholder="0.00"
            returnKeyType="done"
            onSubmitEditing={addItem}
            containerStyle={styles.flex}
          />
        </View>
        <View style={styles.lineTotal}>
          <Text style={styles.lineTotalLabel}>Item Total</Text>
          <Text style={styles.lineTotalValue}>{formatINR(pendingTotal)}</Text>
        </View>
        <Button
          title="Add Item"
          icon={Plus}
          variant="secondary"
          onPress={addItem}
          style={styles.addBtn}
        />
      </Card>

      <SectionTitle title={`Items in this bill (${items.length})`} />
      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon={ShoppingBag}
            title="No items yet"
            text="Add the first item above. It will appear here."
          />
        </Card>
      ) : (
        <Card style={styles.itemsCard}>
          {items.map((i, idx) => (
            <View
              key={i.id}
              style={[styles.itemRow, idx > 0 && styles.itemBorder]}
            >
              <View style={styles.indexDot}>
                <Text style={styles.indexText}>{idx + 1}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.itemName}>{i.name}</Text>
                <Text style={styles.itemMeta}>
                  {formatQty(i.quantity)} × {formatINR(i.rate)}
                </Text>
              </View>
              <Text style={styles.itemTotal}>{formatINR(i.total)}</Text>
              <IconButton
                icon={Trash2}
                label={`Remove ${i.name}`}
                onPress={() => removeItem(i.id)}
                color={colors.danger}
                bg={colors.dangerLight}
                size={34}
              />
            </View>
          ))}
        </Card>
      )}
      <View style={styles.hint}>
        <Clock size={14} color={colors.textMuted} />
        <Text style={styles.hintText}>
          Bill number, date and time are added automatically when you save.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  gap: { width: spacing.md },
  todayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    backgroundColor: colors.glass,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  todayText: { color: colors.white, fontWeight: '700', fontSize: font.small },
  cardTitle: {
    fontSize: font.large,
    fontWeight: '800',
    color: colors.text,
    marginBottom: spacing.md,
  },
  lineTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  lineTotalLabel: {
    color: colors.primaryDark,
    fontWeight: '700',
    fontSize: font.body,
  },
  lineTotalValue: {
    color: colors.primary,
    fontWeight: '900',
    fontSize: font.title,
  },
  addBtn: { marginTop: spacing.md },
  itemsCard: { paddingVertical: spacing.sm },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  itemBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  indexDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexText: {
    color: colors.goldDark,
    fontWeight: '800',
    fontSize: font.small,
  },
  itemName: { fontSize: font.body, fontWeight: '700', color: colors.text },
  itemMeta: { fontSize: font.small, color: colors.textMuted, marginTop: 2 },
  itemTotal: { fontSize: font.body, fontWeight: '800', color: colors.text },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.lg,
    paddingHorizontal: 4,
  },
  hintText: { flex: 1, color: colors.textMuted, fontSize: font.small },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  footerLabel: {
    color: colors.textMuted,
    fontSize: font.small,
    fontWeight: '700',
  },
  footerTotal: { color: colors.primaryDark, fontSize: 26, fontWeight: '900' },
  saveBtn: { minWidth: 150 },
});
