import {
  recentMuscleDays,
  SUGGEST_FOCUSES,
  SUGGEST_LEVELS,
  SUGGEST_MINUTES,
  suggestWorkout,
  type LoadContext,
  type ProgressDto,
  type SuggestFocus,
  type SuggestLevel,
  type WorkoutSummaryDto,
} from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Flame, Info, Play, Repeat, Shuffle, Sparkles, UserRound } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, SectionTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { useRestTimer } from '@/lib/rest-timer';
import { useMe } from '@/lib/queries';
import { formatDuration, useLibrary } from '@/lib/training';
import { useWorkout } from '@/lib/workout-store';
import { color, fonts, radius, type } from '@/theme';

function Chips<T extends string | number>({
  value,
  options,
  label,
  onChange,
}: {
  value: T;
  options: readonly T[];
  label: (v: T) => string;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => (
        <Pressable
          key={String(o)}
          onPress={() => onChange(o)}
          accessibilityRole="radio"
          accessibilityState={{ selected: o === value }}
          style={[styles.chip, o === value && styles.chipActive]}
        >
          <Text style={[styles.chipText, o === value && { color: color.text.primary }]}>
            {label(o)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const ageOf = (iso: string | null) => {
  if (!iso) return null;
  const b = new Date(iso);
  const n = new Date();
  const before = n < new Date(n.getFullYear(), b.getMonth(), b.getDate());
  return n.getFullYear() - b.getFullYear() - (before ? 1 : 0);
};

/**
 * "What should I train today?" for members who train on their own: pick what to train in one tap,
 * and every exercise comes with sets, reps and a starting weight. Weights come from what you
 * logged before (so they grow with you), or, for new lifts, cautiously from your profile (body
 * weight, gender, age, experience). Rule-based and works offline.
 */
export function TodaySuggestion({ history }: { history: WorkoutSummaryDto[] }) {
  const { t, i18n } = useTranslation();
  const lib = useLibrary();
  const me = useMe().data;
  const progress = useQuery({
    queryKey: ['me', 'progress', i18n.language],
    queryFn: () => api.get<ProgressDto>('/me/progress', { locale: i18n.language }),
    enabled: Boolean(me),
    staleTime: 5 * 60_000,
  }).data;
  const [focus, setFocus] = useState<SuggestFocus | 'auto'>('auto');
  const [levelPick, setLevelPick] = useState<SuggestLevel | null>(null);
  const level: SuggestLevel = levelPick ?? me?.trainingLevel ?? 'beginner';
  const [minutes, setMinutes] = useState<number>(45);
  const [shuffle, setShuffle] = useState(0);
  // Circuit by default: all exercises in a row with short breaks, easy to follow for anyone.
  const [style, setStyle] = useState<'circuit' | 'sets'>('circuit');
  const today = new Date().toISOString().slice(0, 10);

  const bodyWeightKg = progress?.latestMeasurement?.weightKg ?? null;
  const load: LoadContext = useMemo(
    () => ({
      level,
      gender: me?.gender ?? null,
      bodyWeightKg,
      age: ageOf(me?.birthDate ?? null),
      bests: Object.fromEntries(
        (progress?.records ?? []).map((r) => [
          r.exerciseId,
          { e1rm: r.estimated1rmKg, weight: r.bestWeightKg },
        ]),
      ),
    }),
    [level, me?.gender, me?.birthDate, bodyWeightKg, progress?.records],
  );

  const suggestion = useMemo(() => {
    if (!lib.data?.length) return null;
    const recentDays = recentMuscleDays(
      history.map((w) => ({ startedAt: w.startedAt, exerciseIds: w.exercises.map((e) => e.id) })),
      lib.data,
    );
    return suggestWorkout(lib.data, {
      focus,
      level,
      minutes,
      recentDays,
      seed: `${today}#${shuffle}`,
      load,
      circuit: style === 'circuit',
    });
  }, [lib.data, history, focus, level, minutes, today, shuffle, load, style]);

  if (!suggestion) return null;
  // Missing details make the starting weights less personal: say what to add.
  const missing = !me?.gender || !me?.birthDate || !me?.trainingLevel || !bodyWeightKg;

  return (
    <>
      <SectionTitle>{t('app.suggest.title')}</SectionTitle>
      <Card style={{ gap: 14 }}>
        <View style={{ gap: 8 }}>
          <Text style={type.label}>{t('app.suggest.style_label')}</Text>
          <Chips
            value={style}
            options={['circuit', 'sets'] as const}
            label={(v) => t(`app.suggest.style.${v}`)}
            onChange={setStyle}
          />
        </View>
        <View style={styles.sep} />
        <View style={{ gap: 8 }}>
          <Text style={type.label}>{t('app.suggest.what')}</Text>
          <Chips
            value={focus}
            options={['auto', ...SUGGEST_FOCUSES] as const}
            label={(v) => (v === 'auto' ? t('app.suggest.auto') : t(`app.suggest.focus.${v}`))}
            onChange={setFocus}
          />
        </View>
        <View style={styles.sep} />
        <View style={{ gap: 8 }}>
          <Text style={type.label}>{t('app.suggest.how_long')}</Text>
          <Chips
            value={minutes}
            options={SUGGEST_MINUTES}
            label={(v) => t('app.suggest.minutes', { count: v })}
            onChange={setMinutes}
          />
        </View>
        <View style={styles.sep} />
        <View style={{ gap: 8 }}>
          <Text style={type.label}>{t('app.suggest.level_label')}</Text>
          <Chips
            value={level}
            options={SUGGEST_LEVELS}
            label={(v) => t(`app.suggest.level.${v}`)}
            onChange={setLevelPick}
          />
        </View>

        <View style={styles.sep} />
        <View style={styles.row}>
          <Sparkles size={20} color={color.accent[400]} />
          <View style={{ flex: 1 }}>
            <Text style={type.h3}>{t(`app.suggest.focus.${suggestion.focus}`)}</Text>
            <Text style={type.bodySm}>
              {focus === 'auto' ? t('app.suggest.auto_hint') : t('app.suggest.hint')}
            </Text>
          </View>
          <Pressable
            onPress={() => setShuffle((n) => n + 1)}
            accessibilityRole="button"
            accessibilityLabel={t('app.suggest.shuffle')}
            hitSlop={8}
            style={styles.icon}
          >
            <Shuffle size={18} color={color.text.secondary} />
          </Pressable>
        </View>

        {suggestion.circuit && (
          <View style={styles.circuit}>
            <Repeat size={18} color={color.accent[400]} />
            <Text style={[type.bodySm, { flex: 1, color: color.text.primary }]}>
              {t('app.suggest.circuit_how', {
                rounds: suggestion.circuit.rounds,
                rest: formatDuration(suggestion.circuit.restBetweenRoundsS),
              })}
            </Text>
          </View>
        )}
        {suggestion.warmUp && (
          <View style={styles.item}>
            <Flame size={16} color={color.status.warning} />
            <Text style={[type.body, { flex: 1 }]} numberOfLines={2}>
              {t('app.suggest.warm_up')}: {suggestion.warmUp.name}
            </Text>
            <Text style={styles.prescription}>
              {t('app.suggest.minutes', { count: suggestion.warmUp.minutes })}
            </Text>
          </View>
        )}
        {suggestion.items.length ? (
          <View style={{ gap: 2 }}>
            {suggestion.items.map((it) => (
              <Pressable
                key={it.exerciseId}
                onPress={() =>
                  router.push({ pathname: '/exercises/[id]', params: { id: it.exerciseId } })
                }
                accessibilityRole="link"
                style={styles.item}
              >
                <Text style={[type.body, { flex: 1 }]} numberOfLines={2}>
                  {it.name}
                </Text>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.prescription}>
                    {suggestion.circuit
                      ? `${it.targetReps && !/s$/.test(it.reps) ? it.targetReps : it.reps}`
                      : `${it.sets} × ${it.targetReps ?? it.reps}`}
                    {it.weightKg != null ? ` · ${String(it.weightKg).replace('.', ',')} kg` : ''}
                  </Text>
                  <Text style={styles.rest}>⏱ {formatDuration(it.restS)}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : (
          <Text style={type.bodySm}>{t('app.suggest.empty')}</Text>
        )}

        <View style={styles.sep} />
        <View style={styles.note}>
          <Info size={16} color={color.text.secondary} />
          <Text style={[type.bodySm, { flex: 1 }]}>
            {t(level === 'beginner' ? 'app.suggest.safety_beginner' : 'app.suggest.safety')}
          </Text>
        </View>
        {missing && (
          <Pressable
            onPress={() => router.push('/profile')}
            accessibilityRole="link"
            style={styles.note}
          >
            <UserRound size={16} color={color.accent[400]} />
            <Text style={[type.bodySm, { flex: 1, color: color.accent[400] }]}>
              {t('app.suggest.complete_profile')}
            </Text>
          </Pressable>
        )}

        {suggestion.items.length > 0 && (
          <Button
            label={t('app.suggest.start')}
            icon={Play}
            onPress={() => {
              // The rest timer follows the plan: short breaks in a circuit, normal ones otherwise.
              useRestTimer.getState().setSeconds(suggestion.items[0]!.restS);
              useWorkout.getState().startFromPlan([
                ...(suggestion.warmUp
                  ? [
                      {
                        exerciseId: suggestion.warmUp.exerciseId,
                        sets: 1,
                        weightKg: null,
                        reps: null,
                      },
                    ]
                  : []),
                ...suggestion.items.map((it) => ({
                  exerciseId: it.exerciseId,
                  sets: it.sets,
                  weightKg: it.weightKg,
                  reps: it.targetReps,
                  durationS: it.durationS,
                })),
              ]);
              router.push('/workout');
            }}
          />
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minHeight: 34,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: color.border.subtle,
  },
  chipActive: { borderColor: color.accent[500], backgroundColor: color.accent.tint },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, color: color.text.secondary },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border.subtle,
  },
  prescription: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: color.text.primary,
    fontVariant: ['tabular-nums'],
  },
  rest: { fontFamily: fonts.medium, fontSize: 11, color: color.text.muted },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  // Thin lines between the parts of the card, so it reads in steps (one card all the same).
  sep: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.border.strong,
    marginVertical: 2,
  },
  circuit: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    padding: 12,
    borderRadius: radius.sm,
    backgroundColor: color.accent.tint,
  },
});
