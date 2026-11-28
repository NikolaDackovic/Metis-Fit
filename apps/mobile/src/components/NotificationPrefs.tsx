import type { NotificationPreferencesDto } from '@grit/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Toggle } from '@/components/Toggle';
import { useWebPushState, WebPushCard } from '@/components/WebPushCard';
import { Card, SectionTitle, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { pushSupported } from '@/lib/push';
import { color, fonts, type } from '@/theme';

type BoolPref = Exclude<keyof NotificationPreferencesDto, 'bedtime'>;
const BEDTIMES = ['21:30', '22:00', '22:30', '23:00', '23:30', '00:00'];

/** Push and per-category notification switches (also shown in Profile). */
export function NotificationPrefs() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [webPush, setWebPush] = useWebPushState();
  const key = ['me', 'notification-preferences'];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<NotificationPreferencesDto>('/me/notification-preferences'),
  });
  const save = useMutation({
    mutationFn: (patch: Partial<NotificationPreferencesDto>) =>
      api.put<NotificationPreferencesDto>('/me/notification-preferences', patch),
    onMutate: (patch) => {
      const prev = qc.getQueryData<NotificationPreferencesDto>(key);
      if (prev) qc.setQueryData(key, { ...prev, ...patch });
      return { prev };
    },
    onError: (_e, _p, ctx) => ctx?.prev && qc.setQueryData(key, ctx.prev),
    onSuccess: (d) => qc.setQueryData(key, d),
  });
  if (!q.data) return <Skeleton height={220} />;
  const rows: Array<{ k: BoolPref; label: string; hint: string }> = [
    ...(pushSupported || webPush === 'on'
      ? [
          {
            k: 'pushEnabled' as const,
            label: t('app.notifications.push'),
            hint: t('app.notifications.push_hint'),
          },
        ]
      : []),
    {
      k: 'membership',
      label: t('app.notifications.membership'),
      hint: t('app.notifications.membership_hint'),
    },
    {
      k: 'classes',
      label: t('app.notifications.classes'),
      hint: t('app.notifications.classes_hint'),
    },
    { k: 'club', label: t('app.notifications.club'), hint: t('app.notifications.club_hint') },
    {
      k: 'coaching',
      label: t('app.notifications.coaching'),
      hint: t('app.notifications.coaching_hint'),
    },
    {
      k: 'marketing',
      label: t('app.notifications.marketing'),
      hint: t('app.notifications.marketing_hint'),
    },
  ];
  return (
    <>
      <WebPushCard state={webPush} onChange={setWebPush} />
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {rows.map((r, i) => (
          <View key={r.k} style={[styles.pref, i > 0 && styles.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={type.body}>{r.label}</Text>
              <Text style={type.bodySm}>{r.hint}</Text>
            </View>
            <Toggle
              value={q.data[r.k]}
              onValueChange={(v) => save.mutate({ [r.k]: v })}
              accessibilityLabel={r.label}
            />
          </View>
        ))}
      </Card>
      <SectionTitle>{t('app.notifications.reminders')}</SectionTitle>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <View style={styles.pref}>
          <View style={{ flex: 1 }}>
            <Text style={type.body}>{t('app.notifications.water')}</Text>
            <Text style={type.bodySm}>{t('app.notifications.water_hint')}</Text>
          </View>
          <Toggle
            value={q.data.waterReminder}
            onValueChange={(v) => save.mutate({ waterReminder: v })}
            accessibilityLabel={t('app.notifications.water')}
          />
        </View>
        <View style={[styles.pref, styles.divider]}>
          <View style={{ flex: 1 }}>
            <Text style={type.body}>{t('app.notifications.bedtime')}</Text>
            <Text style={type.bodySm}>{t('app.notifications.bedtime_hint')}</Text>
          </View>
          <Toggle
            value={q.data.bedtime !== null}
            onValueChange={(v) => save.mutate({ bedtime: v ? '23:00' : null })}
            accessibilityLabel={t('app.notifications.bedtime')}
          />
        </View>
        {q.data.bedtime !== null && (
          <View style={styles.times} accessibilityLabel={t('app.notifications.bedtime_pick')}>
            {BEDTIMES.map((time) => {
              const on = q.data!.bedtime === time;
              return (
                <Pressable
                  key={time}
                  onPress={() => save.mutate({ bedtime: time })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[styles.chip, on && styles.chipOn]}
                >
                  <Text style={[styles.chipText, on && { color: color.onAccent }]}>{time}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  pref: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: color.border.subtle },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: color.border.subtle,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: color.accent[500], borderColor: color.accent[500] },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, color: color.text.primary },
});
