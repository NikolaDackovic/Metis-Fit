import type { ProgressDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronRight, Scale } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { dirIcon } from '@/lib/rtl';
import { color, fonts, radius, type } from '@/theme';
import { Card } from './ui';

/**
 * My body at a glance in Profile: current weight (last measurement), height and BMI, with the
 * date. Tapping opens Progress, where a new measurement is added and the trend is shown.
 */
export function BodyCard() {
  const { t } = useTranslation();
  const f = useFormat();
  const progress = useQuery({
    queryKey: ['me', 'progress'],
    queryFn: () => api.get<ProgressDto>('/me/progress'),
  });
  const m = progress.data?.latestMeasurement ?? null;
  const num = (v: number | null | undefined, unit: string) =>
    v == null ? '-' : `${f.number(Math.round(v * 10) / 10)} ${unit}`.trim();

  return (
    <Pressable
      onPress={() => router.push('/progress')}
      accessibilityRole="link"
      accessibilityLabel={t('app.profile.body')}
    >
      <Card style={{ gap: 12 }}>
        <View style={styles.head}>
          <View style={styles.icon}>
            <Scale size={18} color={color.accent[400]} />
          </View>
          <Text style={[type.label, { flex: 1 }]}>{t('app.profile.body')}</Text>
          <ChevronRight style={dirIcon} size={18} color={color.text.muted} />
        </View>
        {m ? (
          <>
            <View style={styles.stats}>
              <Stat label={t('app.progress.m.weightKg')} value={num(m.weightKg, 'kg')} big />
              <Stat label={t('app.progress.m.heightCm')} value={num(m.heightCm, 'cm')} />
              <Stat label="BMI" value={num(m.bmi, '')} />
            </View>
            <Text style={type.bodySm}>
              {t('app.profile.body_measured', {
                date: f.date(m.measuredOn, { day: 'numeric', month: 'long', year: 'numeric' }),
              })}
            </Text>
          </>
        ) : (
          <Text style={type.body}>{t('app.profile.body_empty')}</Text>
        )}
      </Card>
    </Pressable>
  );
}

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={type.bodySm} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.value, big && styles.big]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: color.accent.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: { flexDirection: 'row', gap: 8 },
  stat: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    padding: 10,
    borderRadius: radius.sm,
    backgroundColor: color.bg.surface2,
  },
  value: { fontFamily: fonts.bold, fontSize: 16, color: color.text.primary },
  big: { color: color.accent[400] },
});
