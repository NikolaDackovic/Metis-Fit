import type { MemberTabDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { Coffee, PackageCheck } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { BackHeader } from '@/components/BackHeader';
import { Card, EmptyState, ErrorNote, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { color, fonts, type } from '@/theme';

/** What I have borrowed from the gym (towel, lock...) and café orders I have not paid yet. */
export default function TabScreen() {
  const { t } = useTranslation();
  const f = useFormat();
  const q = useQuery({
    queryKey: ['me', 'tab'],
    queryFn: () => api.get<MemberTabDto | null>('/me/tab'),
  });
  const d = q.data;
  return (
    <Screen refreshing={q.isFetching} onRefresh={() => void q.refetch()}>
      <BackHeader title={t('app.tab.title')} />
      {q.isPending ? (
        <Skeleton height={200} />
      ) : q.isError ? (
        <ErrorNote message={q.error instanceof ApiError ? q.error.message : 'errors.internal'} />
      ) : !d || (d.loans.length === 0 && d.unpaidOrders.length === 0) ? (
        <Card>
          <EmptyState icon={PackageCheck} title={t('app.tab.empty')} />
        </Card>
      ) : (
        <>
          {d.loans.length > 0 && (
            <>
              <SectionTitle>{t('app.tab.have')}</SectionTitle>
              <Card style={styles.card}>
                {d.loans.map((l, i) => (
                  <View key={l.id} style={[styles.row, i > 0 && styles.divider]}>
                    <PackageCheck size={20} color={color.accent[400]} />
                    <View style={{ flex: 1 }}>
                      <Text style={type.body}>{l.item}</Text>
                      <Text style={type.bodySm}>
                        {t('app.tab.since', { date: f.dateTime(l.lentAt) })}
                      </Text>
                    </View>
                  </View>
                ))}
              </Card>
            </>
          )}
          {d.unpaidOrders.length > 0 && (
            <>
              <SectionTitle>{t('app.tab.unpaid')}</SectionTitle>
              <Card style={styles.card}>
                {d.unpaidOrders.map((o, i) => (
                  <View key={o.id} style={[styles.row, i > 0 && styles.divider]}>
                    <Coffee size={20} color={color.status.warning} />
                    <View style={{ flex: 1 }}>
                      <Text style={type.body} numberOfLines={2}>
                        {o.items || `#${o.number}`}
                      </Text>
                      <Text style={type.bodySm}>{f.dateTime(o.createdAt)}</Text>
                    </View>
                    <Text style={styles.amount}>{f.money(o.total, o.currency)}</Text>
                  </View>
                ))}
                <View style={[styles.row, styles.divider]}>
                  <Text style={[type.h3, { flex: 1 }]}>{t('app.tab.total')}</Text>
                  <Text style={[styles.amount, { color: color.status.warning }]}>
                    {f.money(d.unpaidTotal, d.currency)}
                  </Text>
                </View>
              </Card>
            </>
          )}
          <Text style={type.bodySm}>{t('app.tab.hint')}</Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 0, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: color.border.subtle },
  amount: { fontFamily: fonts.bold, fontSize: 15, color: color.text.primary },
});
