import type { LeaderboardDto } from '@grit/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Medal, Trophy } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { BackHeader } from '@/components/BackHeader';
import { Toggle } from '@/components/Toggle';
import { Card, ErrorNote, Screen, Skeleton } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { color, fonts, type } from '@/theme';

const MEDAL = ['#E8B931', '#B8C0CC', '#C98A4B'];

/**
 * This month's ranking of gym visits (days with an entry). Members choose to be listed; others see
 * only their first name and last initial. Everyone sees their own count and place.
 */
export default function LeaderboardScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const qc = useQueryClient();
  const key = ['me', 'leaderboard'];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<LeaderboardDto | null>('/me/leaderboard'),
  });
  const toggle = useMutation({
    mutationFn: (visible: boolean) => api.put('/me/leaderboard', { visible }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
  const d = q.data;
  const month = d ? f.date(`${d.month}-01`, { month: 'long', year: 'numeric' }) : '';

  return (
    <Screen>
      <BackHeader title={t('app.leaderboard.title')} />
      {q.isPending ? (
        <Skeleton height={320} />
      ) : q.isError ? (
        <ErrorNote message={q.error instanceof ApiError ? q.error.message : 'errors.internal'} />
      ) : !d ? (
        <Card>
          <Text style={type.body}>{t('app.leaderboard.no_membership')}</Text>
        </Card>
      ) : (
        <>
          <Card style={styles.me}>
            <View style={styles.meIcon}>
              <Trophy size={26} color={color.accent[400]} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={type.bodySm}>{month}</Text>
              <Text style={type.h3}>{t('app.leaderboard.my_days', { count: d.me.days })}</Text>
              <Text style={type.bodySm}>
                {d.me.rank
                  ? t(d.visible ? 'app.leaderboard.my_rank' : 'app.leaderboard.my_rank_hidden', {
                      rank: d.me.rank,
                    })
                  : t('app.leaderboard.first_visit')}
              </Text>
            </View>
          </Card>

          <Card style={styles.optin}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={type.body}>{t('app.leaderboard.show_me')}</Text>
              <Text style={type.bodySm}>{t('app.leaderboard.show_me_hint')}</Text>
            </View>
            <Toggle
              value={toggle.isPending ? Boolean(toggle.variables) : d.visible}
              onValueChange={(v) => toggle.mutate(v)}
              accessibilityLabel={t('app.leaderboard.show_me')}
            />
          </Card>
          {toggle.error && (
            <ErrorNote
              message={toggle.error instanceof ApiError ? toggle.error.message : 'errors.internal'}
            />
          )}

          <Text style={[type.label, { marginTop: 4 }]}>{t('app.leaderboard.top')}</Text>
          {d.top.length === 0 ? (
            <Card>
              <Text style={type.bodySm}>{t('app.leaderboard.empty')}</Text>
            </Card>
          ) : (
            <Card style={{ paddingVertical: 0, overflow: 'hidden' }}>
              {d.top.map((r, i) => (
                <View
                  key={`${r.rank}-${i}`}
                  style={[styles.row, i > 0 && styles.divider, r.isMe && styles.rowMe]}
                >
                  <View style={styles.rank}>
                    {r.rank <= 3 ? (
                      <Medal size={20} color={MEDAL[r.rank - 1]} />
                    ) : (
                      <Text style={styles.rankText}>{r.rank}</Text>
                    )}
                  </View>
                  <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>
                    {r.name}
                    {r.isMe ? ` · ${t('app.leaderboard.you')}` : ''}
                  </Text>
                  <Text style={styles.days}>{t('app.leaderboard.days', { count: r.days })}</Text>
                </View>
              ))}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  meIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.tint,
  },
  optin: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowMe: { backgroundColor: color.accent.tint, marginHorizontal: -16, paddingHorizontal: 16 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border.subtle },
  rank: { width: 28, alignItems: 'center' },
  rankText: { fontFamily: fonts.bold, fontSize: 15, color: color.text.secondary },
  days: { fontFamily: fonts.semibold, fontSize: 14, color: color.text.primary },
});
