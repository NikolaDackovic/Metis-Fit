import type { TrainingCheckBody, TrainingCheckDto } from '@grit/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Dumbbell, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { color, fonts, radius, type } from '@/theme';
import { Card } from './ui';

/**
 * On Home once a booked class or trainer session has started: "did the training happen?". A yes
 * counts its calories burned in My day; a no keeps them out (nothing else changes). The trainer's
 * attendance mark, when given, already answers it and the card does not show.
 */
export function TrainingCheckCard() {
  const { t } = useTranslation();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['me', 'training-checks'],
    queryFn: () => api.get<TrainingCheckDto[]>('/me/training-checks'),
    refetchInterval: 5 * 60_000,
  });
  const answer = useMutation({
    mutationFn: (b: TrainingCheckBody) => api.post<TrainingCheckDto[]>('/me/training-checks', b),
    meta: { toastError: true },
    onSuccess: (d) => {
      qc.setQueryData(['me', 'training-checks'], d);
      void qc.invalidateQueries({ queryKey: ['me', 'food-log'] });
      void qc.invalidateQueries({ queryKey: ['me', 'week'] });
    },
  });
  const items = q.data ?? [];
  if (!items.length) return null;

  return (
    <>
      {items.map((c) => {
        const busy = answer.isPending && answer.variables?.id === c.id;
        return (
          <Card key={`${c.kind}:${c.id}`} style={styles.card}>
            <View style={styles.head}>
              <View style={styles.icon}>
                <Dumbbell size={18} color={color.accent[400]} />
              </View>
              <Text style={[type.label, { flex: 1 }]}>{t('app.tcheck.title')}</Text>
            </View>
            <Text style={type.h3}>
              {t('app.tcheck.question', {
                title: c.title,
                time: f.time(c.startsAt),
              })}
            </Text>
            <Text style={type.bodySm}>{t('app.tcheck.kcal', { kcal: c.kcal })}</Text>
            <View style={styles.row}>
              <Pressable
                onPress={() => answer.mutate({ kind: c.kind, id: c.id, attended: true })}
                disabled={busy}
                accessibilityRole="button"
                style={[styles.btn, styles.yes, busy && { opacity: 0.5 }]}
              >
                <Check size={18} color={color.onAccent} />
                <Text style={[styles.btnText, { color: color.onAccent }]}>
                  {t('app.tcheck.yes')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => answer.mutate({ kind: c.kind, id: c.id, attended: false })}
                disabled={busy}
                accessibilityRole="button"
                style={[styles.btn, styles.no, busy && { opacity: 0.5 }]}
              >
                <X size={18} color={color.text.primary} />
                <Text style={styles.btnText}>{t('app.tcheck.no')}</Text>
              </Pressable>
            </View>
          </Card>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, borderColor: color.accent[500] },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: color.accent.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', gap: 10 },
  btn: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  yes: { backgroundColor: color.accent[500] },
  no: { borderWidth: 1, borderColor: color.border.strong },
  btnText: { fontFamily: fonts.bold, fontSize: 14, color: color.text.primary },
});
