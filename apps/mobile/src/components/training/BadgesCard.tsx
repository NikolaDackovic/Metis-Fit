import type { BadgesDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, Dumbbell, Flame, Users, type LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { Card, SectionTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { color, fonts, type } from '@/theme';

const ICON: Record<BadgesDto[number]['kind'], LucideIcon> = {
  workouts: Dumbbell,
  streak: Flame,
  visits: CalendarCheck,
  classes: Users,
};

/** Badges: each row is a ladder (e.g. 1, 10, 50, 100 workouts) with the next step to reach. */
export function BadgesCard() {
  const { t } = useTranslation();
  const f = useFormat();
  const q = useQuery({
    queryKey: ['me', 'badges'],
    queryFn: () => api.get<BadgesDto>('/me/badges'),
    staleTime: 60_000,
  });
  if (!q.data?.length) return null;
  const earned = q.data.reduce((s, b) => s + b.levels.filter((l) => b.value >= l).length, 0);
  const total = q.data.reduce((s, b) => s + b.levels.length, 0);

  return (
    <>
      <SectionTitle>{t('app.badges.title', { earned, total })}</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {q.data.map((b, i) => {
          const Icon = ICON[b.kind];
          const next = b.levels.find((l) => b.value < l);
          return (
            <View key={b.kind} style={[styles.row, i > 0 && styles.divider]}>
              <Icon size={20} color={color.accent[400]} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={type.body} numberOfLines={1}>
                  {t(`app.badges.kind.${b.kind}`)}
                </Text>
                <View style={styles.medals}>
                  {b.levels.map((l) => {
                    const on = b.value >= l;
                    return (
                      <View
                        key={l}
                        style={[styles.medal, on && styles.medalOn]}
                        accessibilityLabel={`${f.number(l)}${on ? ' ✓' : ''}`}
                      >
                        <Text style={[styles.medalText, on && { color: color.onAccent }]}>
                          {f.number(l)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
                <Text style={type.bodySm}>
                  {next === undefined
                    ? t('app.badges.all_done')
                    : t('app.badges.next', {
                        value: f.number(b.value),
                        next: f.number(next),
                      })}
                </Text>
              </View>
            </View>
          );
        })}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingVertical: 14 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border.subtle },
  medals: { flexDirection: 'row', gap: 8 },
  medal: {
    minWidth: 40,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: color.border.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalOn: { backgroundColor: color.accent[500], borderColor: color.accent[500] },
  medalText: { fontFamily: fonts.bold, fontSize: 12, color: color.text.muted },
});
