import { INTL_LOCALE, normalizeLocale } from '@grit/translations/core';
import { CalendarDays, Check, ChevronDown, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { color, fonts, radius, type } from '@/theme';

const ITEM = 40;
const VISIBLE = 5;
const FIRST_YEAR = 1942;
/** Where the wheels start when nothing is set yet: 1 January 2000. */
const START = { d: 1, m: 1, y: 2000 };

/** Days in a month, leap years included (29 February only in a leap year). */
const daysIn = (m: number, y: number) => new Date(y, m, 0).getDate();
const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (d: number, m: number, y: number) => `${y}-${pad(m)}-${pad(d)}`;
const fromIso = (iso: string | null | undefined) => {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
};

/**
 * Birth date like the iPhone clock: three wheels (day, month, year) turned up and down. Optional:
 * shown as one row until opened; a date set elsewhere in the app is filled in. Years run from
 * 1942 to the current year; 29 February exists only in leap years.
 */
export function BirthDateField({
  label,
  value,
  onChange,
}: {
  label: string;
  /** YYYY-MM-DD or null (not set). */
  value: string | null;
  onChange: (iso: string | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const loc = INTL_LOCALE[normalizeLocale(i18n.language)];
  const shown = value
    ? new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long', year: 'numeric' }).format(
        new Date(`${value}T12:00:00`),
      )
    : t('app.date.not_set');

  return (
    <View style={{ gap: 8 }}>
      <Text style={type.label}>{label}</Text>
      <Pressable
        onPress={() => {
          if (!open && !value) onChange(toIso(START.d, START.m, START.y));
          setOpen(!open);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.row}
      >
        <CalendarDays size={18} color={color.accent[400]} />
        <Text style={[type.body, { flex: 1 }, !value && { color: color.text.muted }]}>{shown}</Text>
        {value && (
          <Pressable
            onPress={() => {
              onChange(null);
              setOpen(false);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('app.date.clear')}
            hitSlop={8}
          >
            <X size={18} color={color.text.muted} />
          </Pressable>
        )}
        <ChevronDown
          size={18}
          color={color.text.muted}
          style={open ? { transform: [{ rotate: '180deg' }] } : undefined}
        />
      </Pressable>
      {open && value && (
        <>
          <DateWheel value={value} onChange={(v) => onChange(v)} />
          <Pressable onPress={() => setOpen(false)} accessibilityRole="button" style={styles.done}>
            <Check size={18} color={color.onAccent} />
            <Text style={styles.doneText}>{t('app.date.done')}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

/** The three wheels themselves (always a full date). */
export function DateWheel({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const { t, i18n } = useTranslation();
  const loc = INTL_LOCALE[normalizeLocale(i18n.language)];
  const cur = fromIso(value) ?? START;
  const thisYear = new Date().getFullYear();
  const years = useMemo(
    () => Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i),
    [thisYear],
  );
  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) =>
        new Intl.DateTimeFormat(loc, { month: 'long' }).format(new Date(2000, i, 15)),
      ),
    [loc],
  );
  const days = Array.from({ length: daysIn(cur.m, cur.y) }, (_, i) => i + 1);

  const set = (p: Partial<typeof cur>) => {
    const next = { ...cur, ...p };
    // 31 → 30 / 28 / 29 when the month (or a non-leap year) has fewer days.
    next.d = Math.min(next.d, daysIn(next.m, next.y));
    onChange(toIso(next.d, next.m, next.y));
  };

  return (
    <View style={styles.wheels}>
      <View pointerEvents="none" style={styles.band} />
      <Wheel
        label={t('app.date.day')}
        items={days.map(String)}
        index={cur.d - 1}
        onPick={(i) => set({ d: i + 1 })}
        flex={0.8}
      />
      <Wheel
        label={t('app.date.month')}
        items={months}
        index={cur.m - 1}
        onPick={(i) => set({ m: i + 1 })}
        flex={1.6}
      />
      <Wheel
        label={t('app.date.year')}
        items={years.map(String)}
        index={Math.max(0, years.indexOf(cur.y))}
        onPick={(i) => set({ y: years[i]! })}
        flex={1}
      />
    </View>
  );
}

function Wheel({
  label,
  items,
  index,
  onPick,
  flex,
}: {
  label: string;
  items: string[];
  index: number;
  onPick: (i: number) => void;
  flex: number;
}) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settled = useRef(index);

  // Follow a value set from outside (or a day clamped by a shorter month).
  useEffect(() => {
    if (settled.current === index) return;
    settled.current = index;
    ref.current?.scrollTo({ y: index * ITEM, animated: false });
  }, [index]);
  useEffect(() => {
    const id = setTimeout(() => ref.current?.scrollTo({ y: index * ITEM, animated: false }), 0);
    return () => clearTimeout(id);
    // Only once: the starting position.
  }, []);

  const settle = (y: number) => {
    const i = Math.max(0, Math.min(items.length - 1, Math.round(y / ITEM)));
    ref.current?.scrollTo({ y: i * ITEM, animated: true });
    if (i !== settled.current) {
      settled.current = i;
      onPick(i);
    }
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    // The web has no "scroll ended" event: settle shortly after the last movement.
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => settle(y), 140);
  };

  return (
    <View style={{ flex, gap: 4 }}>
      <Text style={styles.wheelLabel}>{label}</Text>
      <ScrollView
        ref={ref}
        style={{ height: ITEM * VISIBLE }}
        contentContainerStyle={{ paddingVertical: ITEM * Math.floor(VISIBLE / 2) }}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM}
        decelerationRate="fast"
        scrollEventThrottle={32}
        onScroll={onScroll}
        nestedScrollEnabled
        accessibilityLabel={`${label}: ${items[index] ?? ''}`}
      >
        {items.map((it, i) => (
          <Pressable
            key={it + i}
            onPress={() => {
              ref.current?.scrollTo({ y: i * ITEM, animated: true });
              settled.current = i;
              onPick(i);
            }}
            style={styles.item}
            accessibilityRole="button"
          >
            <Text style={[styles.itemText, i === index && styles.itemOn]} numberOfLines={1}>
              {it}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  done: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: radius.sm,
    backgroundColor: color.accent[500],
  },
  doneText: { fontFamily: fonts.bold, fontSize: 15, color: color.onAccent },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: color.border.subtle,
    backgroundColor: color.bg.surface2,
  },
  wheels: {
    flexDirection: 'row',
    gap: 6,
    padding: 8,
    borderRadius: radius.md,
    backgroundColor: color.bg.surface2,
    // Web: the wheels scroll on their own, never the page behind.
    ...(Platform.OS === 'web' ? ({ overscrollBehavior: 'contain' } as object) : {}),
  },
  band: {
    position: 'absolute',
    left: 8,
    right: 8,
    // Under the label row (≈ 18 px) plus two items: the middle row is the chosen one.
    top: 8 + 18 + ITEM * 2,
    height: ITEM,
    borderRadius: radius.sm,
    backgroundColor: color.accent.tint,
    borderWidth: 1,
    borderColor: color.accent[500],
  },
  wheelLabel: {
    height: 14,
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: color.text.muted,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  item: { height: ITEM, alignItems: 'center', justifyContent: 'center' },
  itemText: { fontFamily: fonts.medium, fontSize: 16, color: color.text.muted },
  itemOn: { fontFamily: fonts.bold, color: color.text.primary },
});
