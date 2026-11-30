import type { PublicClubDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronRight, MapPin, Search } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { GymLogo } from '@/components/GymLogo';
import { GymsMap } from '@/components/GymsMap';
import { Card, EmptyState, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { dirIcon } from '@/lib/rtl';
import { color, fonts, radius, type } from '@/theme';

/**
 * All active gyms on the platform: on a map (a pin per gym) and as a list searchable by name or
 * city; a tap opens the gym's page.
 */
export function GymDirectory() {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const list = useQuery({
    queryKey: ['public', 'clubs', q.trim()],
    queryFn: () =>
      api.get<PublicClubDto[]>('/public/clubs', q.trim() ? { q: q.trim() } : undefined),
  });
  // The map always shows every gym (it does not reload while typing a search).
  const all = useQuery({
    queryKey: ['public', 'clubs', ''],
    queryFn: () => api.get<PublicClubDto[]>('/public/clubs'),
  });
  return (
    <View style={{ gap: 12 }}>
      <GymsMap gyms={all.data ?? []} />
      <View style={styles.search}>
        <Search size={18} color={color.text.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={t('app.gyms.search')}
          placeholderTextColor={color.text.muted}
          style={styles.input}
          accessibilityLabel={t('app.gyms.search')}
          autoCorrect={false}
        />
      </View>
      {list.isPending ? (
        <Skeleton height={180} />
      ) : !list.data?.length ? (
        <Card>
          <EmptyState icon={Search} title={t('app.gyms.none_found')} />
        </Card>
      ) : (
        list.data.map((g) => (
          <Pressable
            key={g.id}
            onPress={() => router.push({ pathname: '/gym/[slug]', params: { slug: g.slug } })}
            accessibilityRole="link"
            accessibilityLabel={g.name}
          >
            <Card style={styles.row}>
              <GymLogo name={g.name} logoUrl={g.logoUrl} size={52} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.h3} numberOfLines={1}>
                  {g.name}
                </Text>
                {g.city && (
                  <View style={styles.city}>
                    <MapPin size={14} color={color.text.muted} />
                    <Text style={type.bodySm} numberOfLines={1}>
                      {g.city}
                    </Text>
                  </View>
                )}
              </View>
              <ChevronRight style={dirIcon} size={20} color={color.text.muted} />
            </Card>
          </Pressable>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: color.bg.surface,
    borderWidth: 1,
    borderColor: color.border.subtle,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: color.text.primary,
    fontFamily: fonts.medium,
    fontSize: 15,
    paddingVertical: 10,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
