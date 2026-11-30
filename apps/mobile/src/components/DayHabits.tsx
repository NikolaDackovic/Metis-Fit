import type { CheckinBody, CheckinDayDto } from '@grit/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Droplets, Footprints, Minus, Moon, Plus, Smile } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ApiError } from '@/lib/api';
import { color, fonts, radius, type } from '@/theme';
import { Card, ErrorNote, SectionTitle } from './ui';

const WATER_BLUE = '#4FC3F7';

/**
 * The day's habits under the meals in "My day": sleep, steps, how I feel, water and the last
 * days as small bars. Each tap saves right away (and is undone with a message if it could not be).
 */
export function DayHabits({ day }: { day: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const key = ['me', 'checkin', day];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<CheckinDayDto>(`/me/checkins/${day}`),
  });
  const save = useMutation({
    mutationFn: (b: CheckinBody) => api.put<CheckinDayDto>(`/me/checkins/${day}`, b),
    onMutate: (b) => {
      const prev = qc.getQueryData<CheckinDayDto>(key);
      if (prev) qc.setQueryData(key, { ...prev, checkin: { ...prev.checkin, ...b } });
      return { prev };
    },
    // Not saved (e.g. no internet): back to what the server has; the error below says so.
    onError: (_e, _b, ctx) => ctx?.prev && qc.setQueryData(key, ctx.prev),
    onSuccess: (d) => {
      qc.setQueryData(key, d);
      void qc.invalidateQueries({ queryKey: ['me', 'week'] });
    },
  });
  const c = q.data?.checkin;
  const g = q.data?.goals;
  const patch = (p: CheckinBody) => {
    if (!c) return;
    const { day: _d, ...rest } = c;
    save.mutate({ ...rest, ...p });
  };

  const [steps, setSteps] = useState('');
  useEffect(() => setSteps(c?.steps != null ? String(c.steps) : ''), [c?.steps, day]);

  if (!c || !g) return null;
  const recent = q.data!.recent;

  return (
    <>
      <SectionTitle>{t('app.day.habits')}</SectionTitle>
      <Card style={{ gap: 14 }}>
        <Row icon={<Moon size={20} color={color.accent[400]} />} label={t('app.today.sleep')}>
          <Stepper
            value={c.sleepH != null ? `${c.sleepH} h` : '-'}
            onMinus={() => patch({ sleepH: Math.max(0, (c.sleepH ?? g.sleepH) - 0.5) })}
            onPlus={() => patch({ sleepH: Math.min(24, (c.sleepH ?? g.sleepH - 0.5) + 0.5) })}
            minusLabel={t('app.today.less')}
            plusLabel={t('app.today.more')}
          />
        </Row>
        <Progress value={c.sleepH ?? 0} goal={g.sleepH} />
        <View style={styles.divider} />
        <Row icon={<Footprints size={20} color={color.accent[400]} />} label={t('app.today.steps')}>
          <TextInput
            value={steps}
            onChangeText={(v) => setSteps(v.replace(/\D/g, '').slice(0, 6))}
            onBlur={() => patch({ steps: steps ? Math.min(100000, Number(steps)) : null })}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={color.text.muted}
            style={styles.stepsInput}
            accessibilityLabel={t('app.today.steps')}
          />
        </Row>
        <Progress value={c.steps ?? 0} goal={g.steps} />
      </Card>

      <Card style={{ gap: 14 }}>
        <View style={styles.row}>
          <Smile size={20} color={color.accent[400]} />
          <Text style={[type.h3, { flex: 1 }]}>{t('app.today.feel')}</Text>
        </View>
        <Scale
          label={t('app.today.mood')}
          value={c.mood}
          onChange={(v) => patch({ mood: v })}
          names={t('app.today.mood_scale').split(',')}
        />
        <Scale
          label={t('app.today.energy')}
          value={c.energy}
          onChange={(v) => patch({ energy: v })}
          names={t('app.today.energy_scale').split(',')}
        />
      </Card>

      <Card style={{ gap: 12 }}>
        <Row icon={<Droplets size={20} color={WATER_BLUE} />} label={t('app.today.water')}>
          <Stepper
            value={`${+((c.waterMl ?? 0) / 1000).toFixed(2)} L`}
            onMinus={() => patch({ waterMl: Math.max(0, (c.waterMl ?? 0) - 250) })}
            onPlus={() => patch({ waterMl: Math.min(10000, (c.waterMl ?? 0) + 250) })}
            minusLabel={t('app.today.less')}
            plusLabel={t('app.today.glass')}
          />
        </Row>
        <Progress value={c.waterMl ?? 0} goal={g.waterMl} tint={WATER_BLUE} />
        <Text style={type.bodySm}>{t('app.today.water_goal', { goal: g.waterMl / 1000 })}</Text>
      </Card>

      {recent.length > 1 && (
        <>
          <SectionTitle>{t('app.today.recent')}</SectionTitle>
          <Card style={{ gap: 12 }}>
            <MiniBars
              label={t('app.today.water')}
              values={recent.map((r) => r.waterMl ?? 0)}
              goal={g.waterMl}
            />
            <MiniBars
              label={t('app.today.sleep')}
              values={recent.map((r) => r.sleepH ?? 0)}
              goal={g.sleepH}
            />
            <MiniBars
              label={t('app.today.steps')}
              values={recent.map((r) => r.steps ?? 0)}
              goal={g.steps}
            />
          </Card>
        </>
      )}
      {save.error && (
        <ErrorNote
          message={save.error instanceof ApiError ? save.error.message : 'errors.internal'}
        />
      )}
      <Text style={styles.private}>{t('app.today.private')}</Text>
    </>
  );
}

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      {icon}
      <Text style={[type.h3, { flex: 1 }]} numberOfLines={1}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function Stepper({
  value,
  onMinus,
  onPlus,
  minusLabel,
  plusLabel,
}: {
  value: string;
  onMinus: () => void;
  onPlus: () => void;
  minusLabel: string;
  plusLabel: string;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={onMinus}
        accessibilityRole="button"
        accessibilityLabel={minusLabel}
        style={styles.stepBtn}
        hitSlop={6}
      >
        <Minus size={18} color={color.text.primary} />
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable
        onPress={onPlus}
        accessibilityRole="button"
        accessibilityLabel={plusLabel}
        style={[styles.stepBtn, styles.stepPlus]}
        hitSlop={6}
      >
        <Plus size={18} color={color.onAccent} />
      </Pressable>
    </View>
  );
}

function Progress({ value, goal, tint }: { value: number; goal: number; tint?: string }) {
  const share = goal ? Math.min(1, value / goal) : 0;
  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: goal, now: value }}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${share * 100}%`,
            backgroundColor: share >= 1 ? color.status.success : (tint ?? color.accent[500]),
          },
        ]}
      />
    </View>
  );
}

function Scale({
  label,
  value,
  onChange,
  names,
}: {
  label: string;
  value: number | null;
  onChange: (v: number) => void;
  names: string[];
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={type.label}>
        {label}
        {value != null ? `: ${names[value - 1] ?? value}` : ''}
      </Text>
      <View style={styles.scale}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => onChange(n)}
            accessibilityRole="button"
            accessibilityState={{ selected: value === n }}
            accessibilityLabel={`${label}: ${names[n - 1] ?? n}`}
            style={[styles.scaleBtn, value === n && styles.scaleOn]}
          >
            <Text style={[styles.scaleNum, value === n && { color: color.text.primary }]}>{n}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function MiniBars({ label, values, goal }: { label: string; values: number[]; goal: number }) {
  const max = Math.max(goal, ...values) || 1;
  return (
    <View style={{ gap: 6 }}>
      <Text style={type.bodySm}>{label}</Text>
      <View style={styles.bars}>
        {values.map((v, i) => (
          <View key={i} style={styles.barSlot}>
            <View
              style={[
                styles.bar,
                {
                  height: `${Math.max(4, (v / max) * 100)}%`,
                  backgroundColor: v >= goal ? color.status.success : color.accent[500],
                },
              ]}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  divider: { height: 1, backgroundColor: color.border.subtle },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.surface2,
  },
  stepPlus: { backgroundColor: color.accent[500] },
  stepValue: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: color.text.primary,
    minWidth: 58,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  stepsInput: {
    width: 110,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: color.bg.surface2,
    color: color.text.primary,
    fontFamily: fonts.bold,
    fontSize: 17,
    textAlign: 'center',
  },
  track: { height: 8, borderRadius: 4, backgroundColor: color.bg.surface2, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  scale: { flexDirection: 'row', gap: 8 },
  scaleBtn: {
    flex: 1,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: color.border.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleOn: { borderColor: color.accent[500], backgroundColor: color.accent.tint },
  scaleNum: { fontFamily: fonts.bold, fontSize: 16, color: color.text.secondary },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 48 },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { borderRadius: 2, width: '100%' },
  private: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: color.text.muted,
    textAlign: 'center',
  },
});
