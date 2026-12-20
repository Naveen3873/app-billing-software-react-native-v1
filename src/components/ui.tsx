import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputInstance,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Calendar, ChevronLeft, Minus, Plus } from 'lucide-react-native';
import { colors, font, gradients, radius, shadow, spacing } from '../theme';
import { formatDate } from '../utils/format';

export type IconType = React.ComponentType<{
  size?: number;
  color?: string;
  strokeWidth?: number;
}>;

// ------------------------------------------------------------------ header

export function GradientHeader({
  title,
  subtitle,
  back = true,
  right,
  children,
  extraBottom = 0,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  right?: React.ReactNode;
  children?: React.ReactNode;
  /** extra bottom padding so a card can overlap the header */
  extraBottom?: number;
}) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  return (
    <View
      style={[
        styles.header,
        {
          paddingTop: insets.top + spacing.md,
          paddingBottom: spacing.xl + extraBottom,
        },
      ]}
    >
      <View style={styles.headerRow}>
        {back && navigation.canGoBack() ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={10}
            onPress={() => navigation.goBack()}
            style={({ pressed }) => [
              styles.headerBtn,
              pressed && styles.pressed,
            ]}
          >
            <ChevronLeft size={24} color={colors.white} />
          </Pressable>
        ) : null}
        <View style={styles.flex}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

/** Standard screen: gradient header + scrolling body. */
export function Screen({
  title,
  subtitle,
  back,
  right,
  headerContent,
  overlap = 0,
  footer,
  children,
  scroll = true,
  contentStyle,
  scrollProps,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  right?: React.ReactNode;
  headerContent?: React.ReactNode;
  /** how far the body slides up over the header */
  overlap?: number;
  footer?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  scrollProps?: ScrollViewProps;
}) {
  const insets = useSafeAreaInsets();
  const body = (
    <View style={[styles.body, { marginTop: -overlap }, contentStyle]}>
      {children}
    </View>
  );
  return (
    <View style={styles.screen}>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingBottom: footer ? spacing.lg : insets.bottom + spacing.xxl,
          }}
          {...scrollProps}
        >
          <GradientHeader
            title={title}
            subtitle={subtitle}
            back={back}
            right={right}
            extraBottom={overlap}
          >
            {headerContent}
          </GradientHeader>
          {body}
        </ScrollView>
      ) : (
        <>
          <GradientHeader
            title={title}
            subtitle={subtitle}
            back={back}
            right={right}
            extraBottom={overlap}
          >
            {headerContent}
          </GradientHeader>
          <View style={[styles.flex, { marginTop: -overlap }]}>{children}</View>
        </>
      )}
      {footer ? (
        <View
          style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ buttons

type Variant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'danger'
  | 'ghost'
  | 'gold';

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon: Icon,
  disabled,
  loading,
  style,
  size = 'md',
  testID,
}: {
  title: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconType;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: 'md' | 'lg' | 'sm';
  testID?: string;
}) {
  const v = variantStyles[variant];
  const isDisabled = disabled || loading;
  const height = size === 'lg' ? 56 : size === 'sm' ? 40 : 50;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { minHeight: height, borderColor: v.border },
        v.style,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <View style={styles.buttonInner}>
          {Icon ? (
            <Icon
              size={size === 'sm' ? 16 : 20}
              color={v.fg}
              strokeWidth={2.2}
            />
          ) : null}
          <Text
            style={[
              styles.buttonText,
              {
                color: v.fg,
                fontSize: size === 'sm' ? font.small : font.large,
              },
            ]}
          >
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const variantStyles: Record<
  Variant,
  { style: ViewStyle; fg: string; border: string }
> = {
  primary: {
    style: {
      backgroundImage: gradients.primaryButton,
      boxShadow: shadow.raised,
    } as ViewStyle,
    fg: colors.white,
    border: 'transparent',
  },
  gold: {
    style: { backgroundImage: gradients.gold } as ViewStyle,
    fg: colors.white,
    border: 'transparent',
  },
  danger: {
    style: { backgroundImage: gradients.danger } as ViewStyle,
    fg: colors.white,
    border: 'transparent',
  },
  secondary: {
    style: { backgroundColor: colors.primarySoft },
    fg: colors.primary,
    border: colors.primaryLight,
  },
  outline: {
    style: { backgroundColor: colors.surface },
    fg: colors.primary,
    border: colors.primary,
  },
  ghost: {
    style: { backgroundColor: 'transparent' },
    fg: colors.primary,
    border: 'transparent',
  },
};

export function IconButton({
  icon: Icon,
  onPress,
  color = colors.textMuted,
  bg = colors.divider,
  size = 36,
  label,
}: {
  icon: IconType;
  onPress: () => void;
  color?: string;
  bg?: string;
  size?: number;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
        },
        styles.center,
        pressed && styles.pressed,
      ]}
    >
      <Icon size={size * 0.5} color={color} strokeWidth={2.2} />
    </Pressable>
  );
}

// ------------------------------------------------------------------ surfaces

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({
  title,
  action,
  onAction,
  style,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionRow, style]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function IconBadge({
  icon: Icon,
  color = colors.primary,
  bg = colors.primarySoft,
  size = 44,
}: {
  icon: IconType;
  color?: string;
  bg?: string;
  size?: number;
}) {
  return (
    <View
      style={[
        styles.center,
        {
          width: size,
          height: size,
          borderRadius: size * 0.32,
          backgroundColor: bg,
        },
      ]}
    >
      <Icon size={size * 0.5} color={color} strokeWidth={2.1} />
    </View>
  );
}

export function StatCard({
  icon,
  label,
  value,
  tint = colors.primary,
  bg = colors.primarySoft,
  style,
}: {
  icon: IconType;
  label: string;
  value: string;
  tint?: string;
  bg?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.card, styles.stat, style]}>
      <IconBadge icon={icon} color={tint} bg={bg} size={34} />
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function Badge({
  text,
  tone = 'success',
}: {
  text: string;
  tone?: 'success' | 'warning' | 'danger' | 'neutral';
}) {
  const map = {
    success: [colors.primarySoft, colors.primary],
    warning: [colors.warningLight, colors.warning],
    danger: [colors.dangerLight, colors.danger],
    neutral: [colors.divider, colors.textMuted],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{text}</Text>
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon: Icon,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IconType;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && styles.pressed,
      ]}
    >
      {Icon ? (
        <Icon
          size={15}
          color={selected ? colors.white : colors.textSoft}
          strokeWidth={2.2}
        />
      ) : null}
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Notice({
  text,
  tone = 'warning',
  icon: Icon,
  style,
}: {
  text: string;
  tone?: 'warning' | 'info' | 'danger' | 'success';
  icon?: IconType;
  style?: StyleProp<ViewStyle>;
}) {
  const map = {
    warning: [colors.warningLight, colors.warning],
    info: [colors.infoLight, colors.info],
    danger: [colors.dangerLight, colors.danger],
    success: [colors.primarySoft, colors.primary],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.notice, { backgroundColor: bg }, style]}>
      {Icon ? <Icon size={18} color={fg} strokeWidth={2.2} /> : null}
      <Text style={[styles.noticeText, { color: fg }]}>{text}</Text>
    </View>
  );
}

export function InfoRow({
  label,
  value,
  bold,
  valueStyle,
}: {
  label: string;
  value: string;
  bold?: boolean;
  valueStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, bold && styles.bold, valueStyle]}>
        {value}
      </Text>
    </View>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
}: {
  icon: IconType;
  title: string;
  text?: string;
}) {
  return (
    <View style={styles.empty}>
      <IconBadge
        icon={Icon}
        size={64}
        color={colors.primaryMid}
        bg={colors.primarySoft}
      />
      <Text style={styles.emptyTitle}>{title}</Text>
      {text ? <Text style={styles.emptyText}>{text}</Text> : null}
    </View>
  );
}

export function ProgressBar({ value, tone }: { value: number; tone?: string }) {
  const v = Math.max(0, Math.min(1, value));
  const color =
    tone ??
    (v > 0.85 ? colors.danger : v > 0.6 ? colors.gold : colors.primaryMid);
  return (
    <View style={styles.progressTrack}>
      <View
        style={[
          styles.progressFill,
          { width: `${Math.max(2, v * 100)}%`, backgroundColor: color },
        ]}
      />
    </View>
  );
}

// ------------------------------------------------------------------ inputs

export function Field({
  label,
  icon: Icon,
  prefix,
  containerStyle,
  ...props
}: TextInputProps & {
  label: string;
  icon?: IconType;
  prefix?: string;
  containerStyle?: StyleProp<ViewStyle>;
  ref?: React.Ref<TextInputInstance>;
}) {
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={[styles.field, containerStyle]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={[styles.inputWrap, focused && styles.inputFocused]}>
        {Icon ? (
          <Icon size={18} color={focused ? colors.primary : colors.textMuted} />
        ) : null}
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor="#94A3B8"
          {...props}
          onFocus={e => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={e => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[styles.input, props.style]}
        />
      </View>
    </View>
  );
}

export function QtyStepper({
  label,
  value,
  onChange,
  containerStyle,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const n = Number(value);
  const step = (d: number) => {
    const base = Number.isFinite(n) ? n : 0;
    const next = Math.max(1, Math.round((base + d) * 1000) / 1000);
    onChange(String(next));
  };
  return (
    <View style={[styles.field, containerStyle]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Decrease quantity"
          onPress={() => step(-1)}
          style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
        >
          <Minus size={18} color={colors.primary} strokeWidth={2.5} />
        </Pressable>
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          selectTextOnFocus
          style={styles.stepInput}
          accessibilityLabel={label}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Increase quantity"
          onPress={() => step(1)}
          style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
        >
          <Plus size={18} color={colors.primary} strokeWidth={2.5} />
        </Pressable>
      </View>
    </View>
  );
}

export function openDatePicker(
  value: Date,
  onChange: (d: Date) => void,
  opts: { minimumDate?: Date; maximumDate?: Date } = {},
) {
  DateTimePickerAndroid.open({
    value,
    mode: 'date',
    minimumDate: opts.minimumDate,
    maximumDate: opts.maximumDate,
    positiveButton: { label: 'OK', textColor: colors.primary },
    negativeButton: { label: 'Cancel', textColor: colors.textMuted },
    onChange: (event, date) => {
      if (event.type === 'set' && date) {
        onChange(date);
      }
    },
  });
}

export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  style,
}: {
  label: string;
  value: Date;
  onChange: (d: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.field, style]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatDate(value)}. Tap to change`}
        onPress={() =>
          openDatePicker(value, onChange, { minimumDate, maximumDate })
        }
        style={({ pressed }) => [
          styles.inputWrap,
          pressed && styles.inputFocused,
        ]}
      >
        <Calendar size={18} color={colors.primary} />
        <Text style={styles.dateText}>{formatDate(value)}</Text>
      </Pressable>
    </View>
  );
}

// ------------------------------------------------------------------ styles

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  bold: { fontWeight: '700' },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.45 },
  screen: { flex: 1, backgroundColor: colors.background },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  header: {
    backgroundImage: gradients.header,
    paddingHorizontal: spacing.lg,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  } as ViewStyle,
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: colors.white, fontSize: font.title, fontWeight: '800' },
  headerSubtitle: {
    color: colors.onPrimaryMuted,
    fontSize: font.small,
    marginTop: 2,
    fontWeight: '600',
  },
  footer: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    boxShadow: shadow.bar,
  } as ViewStyle,
  button: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  buttonText: { fontWeight: '700', letterSpacing: 0.2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    boxShadow: shadow.card,
  } as ViewStyle,
  stat: { flex: 1, padding: spacing.md, gap: 6 },
  statValue: {
    color: colors.text,
    fontSize: font.large,
    fontWeight: '800',
    marginTop: 4,
  },
  statLabel: {
    color: colors.textMuted,
    fontSize: font.tiny,
    fontWeight: '600',
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: font.large, fontWeight: '800', color: colors.text },
  sectionAction: {
    fontSize: font.small,
    fontWeight: '700',
    color: colors.primary,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  badgeText: { fontSize: font.tiny, fontWeight: '700' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: { fontSize: font.small, fontWeight: '700', color: colors.textSoft },
  chipTextSelected: { color: colors.white },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  noticeText: {
    flex: 1,
    fontSize: font.small,
    fontWeight: '600',
    lineHeight: 19,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
  },
  infoLabel: {
    color: colors.textMuted,
    fontSize: font.body,
    flexShrink: 1,
    marginRight: spacing.md,
  },
  infoValue: {
    color: colors.text,
    fontSize: font.body,
    flexShrink: 1,
    textAlign: 'right',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: font.large,
    fontWeight: '800',
    color: colors.text,
    marginTop: spacing.sm,
  },
  emptyText: {
    fontSize: font.small,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.divider,
    overflow: 'hidden',
  },
  progressFill: { height: 8, borderRadius: 4 },
  field: { marginBottom: spacing.md },
  fieldLabel: {
    color: colors.textSoft,
    fontSize: font.small,
    fontWeight: '700',
    marginBottom: 6,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 52,
  },
  inputFocused: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    fontSize: font.large,
    color: colors.text,
    paddingVertical: 10,
  },
  prefix: { fontSize: font.large, fontWeight: '700', color: colors.textSoft },
  dateText: { fontSize: font.large, color: colors.text, fontWeight: '700' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: '#F8FAFC',
    minHeight: 52,
    overflow: 'hidden',
  },
  stepBtn: {
    width: 44,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  stepInput: {
    flex: 1,
    textAlign: 'center',
    fontSize: font.large,
    fontWeight: '800',
    color: colors.text,
    paddingVertical: 10,
  },
});
