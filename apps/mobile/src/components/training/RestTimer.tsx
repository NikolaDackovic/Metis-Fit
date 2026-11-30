import { Timer } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDuration } from '@/lib/training';
import { REST_CHOICES, restDoneSignal, useRestTimer } from '@/lib/rest-timer';
import { color, fonts, radius } from '@/theme';

/**
 * Rest between sets: starts by itself when a set is ticked, counts down at the bottom of the
 * screen (−15 s, +15 s, skip) and beeps when it is over. The time is kept as an end moment, so
 * it stays right if the phone was locked in the meantime.
 */
export function RestTimerBar() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const endsAt = useRestTimer((s) => s.endsAt);
  const total = useRestTimer((s) => s.total);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!endsAt) return;
    const tick = () => {
      const n = Date.now();
      setNow(n);
      if (n >= endsAt) {
        useRestTimer.getState().stop();
        restDoneSignal();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [endsAt]);

  if (!endsAt) return null;
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const share = total > 0 ? Math.min(1, left / total) : 0;
  const { add, stop } = useRestTimer.getState();

  return (
    <View
      style={[styles.wrap, { bottom: insets.bottom + 12 }]}
      accessibilityRole="timer"
      accessibilityLabel={t('app.workout.rest_left', { time: formatDuration(left) })}
    >
      <View style={styles.bar}>
        <View style={[styles.fill, { width: `${share * 100}%` }]} />
        <View style={styles.row}>
          <Timer size={20} color={color.accent[400]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{t('app.workout.rest')}</Text>
            <Text style={styles.time}>{formatDuration(left)}</Text>
          </View>
          <Small label="−15" onPress={() => add(-15)} a11y={t('app.workout.rest_less')} />
          <Small label="+15" onPress={() => add(15)} a11y={t('app.workout.rest_more')} />
          <Pressable onPress={stop} accessibilityRole="button" style={styles.skip}>
            <Text style={styles.skipText}>{t('app.workout.rest_skip')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Small({ label, onPress, a11y }: { label: string; onPress: () => void; a11y: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={styles.small}
    >
      <Text style={styles.smallText}>{label}</Text>
    </Pressable>
  );
}

/** "Rest after each set": off, 45 s ... 3 min; one tap, remembered on the device. */
export function RestChoice() {
  const { t } = useTranslation();
  const seconds = useRestTimer((s) => s.seconds);
  return (
    <View style={styles.choice}>
      <View style={styles.choiceHead}>
        <Timer size={16} color={color.text.secondary} />
        <Text style={styles.choiceTitle}>{t('app.workout.rest_after_set')}</Text>
      </View>
      <View style={styles.chips}>
        {REST_CHOICES.map((s) => (
          <Pressable
            key={s}
            onPress={() => useRestTimer.getState().setSeconds(s)}
            accessibilityRole="radio"
            accessibilityState={{ selected: s === seconds }}
            style={[styles.chip, s === seconds && styles.chipOn]}
          >
            <Text style={[styles.chipText, s === seconds && { color: color.onAccent }]}>
              {s === 0 ? t('app.workout.rest_off') : formatDuration(s)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center', zIndex: 40 },
  bar: {
    width: '100%',
    maxWidth: 520,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.elevated,
    borderWidth: 1,
    borderColor: color.accent[500],
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: color.accent.tint,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 },
  label: { fontFamily: fonts.semibold, fontSize: 11, color: color.text.secondary },
  time: {
    fontFamily: fonts.bold,
    fontSize: 24,
    color: color.text.primary,
    fontVariant: ['tabular-nums'],
  },
  small: {
    minWidth: 44,
    height: 40,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
    backgroundColor: color.bg.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallText: { fontFamily: fonts.bold, fontSize: 14, color: color.text.primary },
  skip: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: color.accent[500],
    justifyContent: 'center',
  },
  skipText: { fontFamily: fonts.bold, fontSize: 13, color: color.onAccent },
  choice: { gap: 8 },
  choiceHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  choiceTitle: { fontFamily: fonts.semibold, fontSize: 13, color: color.text.secondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 12,
    height: 34,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.border.subtle,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: color.accent[500], borderColor: color.accent[500] },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, color: color.text.primary },
});
