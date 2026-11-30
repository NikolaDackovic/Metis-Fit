import type { PublicClubDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import {
  Check,
  Clock3,
  Globe,
  Mail,
  MapPin,
  Navigation,
  Phone,
  UserPlus,
  type LucideIcon,
} from 'lucide-react-native';
import { INTL_LOCALE, normalizeLocale } from '@grit/translations/core';
import { createElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BackHeader } from '@/components/BackHeader';
import { GymLogo } from '@/components/GymLogo';
import { Button, Card, Screen, SectionTitle, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { selectedClub } from '@/lib/club-select';
import { switchGym } from '@/lib/gym-switch';
import { clubWeekday } from '@/lib/format';
import type { ClubInfo } from '@/lib/queries';
import { color, fonts, radius, type } from '@/theme';

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
/** A text the gym wrote in several languages ({ sr, en, ... }) or just one string. */
const localized = (v: unknown, lang: string) => {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object') {
    const m = v as Record<string, string>;
    return m[lang] ?? m.sr ?? m.en ?? Object.values(m)[0] ?? null;
  }
  return null;
};
/** Name of an ISO weekday (1 = Monday) in the app language (2024-01-01 was a Monday). */
const weekdayName = (d: number, lang: string) =>
  new Intl.DateTimeFormat(INTL_LOCALE[normalizeLocale(lang)], { weekday: 'long' }).format(
    new Date(2024, 0, d),
  );
/** Map labels in the app language (Serbian in Latin script). */
const mapLang = (lang: string) =>
  normalizeLocale(lang) === 'sr' ? 'sr-Latn' : normalizeLocale(lang);

/**
 * A gym's page, before choosing it: photos, what it offers, hours, contact, where it is (map and
 * directions in Google Maps), then "Choose this gym" or "Join". Read from that gym, whichever gym
 * the app currently uses.
 */
export default function GymScreen() {
  const { t, i18n } = useTranslation();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const q = useQuery({
    queryKey: ['gym', slug],
    queryFn: () => api.getIn<ClubInfo>(slug!, '/public/club'),
    enabled: Boolean(slug),
  });
  const dir = useQuery({
    queryKey: ['public', 'clubs', ''],
    queryFn: () => api.get<PublicClubDto[]>('/public/clubs'),
  });
  const entry = dir.data?.find((c) => c.slug === slug);
  const d = q.data;
  const info = d?.info ?? {};
  const name = str(info.name) ?? entry?.name ?? '';
  const address = str(info.address);
  const phone = str(info.phone);
  const email = str(info.email);
  const website = str(info.website);
  const instagram = str(info.instagram);
  const tagline = localized(info.tagline, i18n.language);
  const cover = d?.loginImageUrl ?? d?.photos[0]?.url ?? null;
  const logo = d?.logoUrl ?? entry?.logoUrl ?? null;
  const isCurrent = selectedClub() === slug;
  const place = [name, address].filter(Boolean).join(', ');
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;
  const today = clubWeekday();

  const choose = async (then: '/' | '/join') => {
    await switchGym(slug!, then);
  };

  return (
    <Screen>
      <BackHeader title={name || t('app.gyms.title')} />
      {q.isPending ? (
        <Skeleton height={320} />
      ) : !d ? (
        <Card>
          <Text style={type.body}>{t('app.gyms.none_found')}</Text>
        </Card>
      ) : (
        <>
          <View style={styles.hero}>
            {cover ? (
              <Image source={{ uri: cover }} style={styles.cover} resizeMode="cover" />
            ) : (
              <View style={[styles.cover, { backgroundColor: color.bg.surface2 }]} />
            )}
            <View style={styles.heroShade} />
            <View style={styles.heroText}>
              <GymLogo name={name} logoUrl={logo} size={56} />
              <View style={{ flex: 1 }}>
                <Text style={styles.heroName} numberOfLines={2}>
                  {name}
                </Text>
                {entry?.city && <Text style={styles.heroCity}>{entry.city}</Text>}
              </View>
            </View>
          </View>

          {tagline && <Text style={type.body}>{tagline}</Text>}

          <View style={styles.actions}>
            {address && (
              <Action
                icon={Navigation}
                label={t('app.gym.directions')}
                onPress={() => void Linking.openURL(directions)}
                primary
              />
            )}
            {phone && (
              <Action
                icon={Phone}
                label={t('app.gym.call')}
                onPress={() => void Linking.openURL(`tel:${phone.replace(/\s/g, '')}`)}
              />
            )}
            {(website ?? instagram) && (
              <Action
                icon={Globe}
                label={t('app.gym.website')}
                onPress={() => void Linking.openURL((website ?? instagram)!)}
              />
            )}
          </View>

          {address && (
            <>
              <SectionTitle>{t('app.gym.where')}</SectionTitle>
              <Card style={{ gap: 12, padding: 12 }}>
                {Platform.OS === 'web' && (
                  <View style={styles.map}>
                    {createElement('iframe', {
                      title: name,
                      src: `https://maps.google.com/maps?q=${encodeURIComponent(place)}&z=15&hl=${mapLang(i18n.language)}&output=embed`,
                      style: { border: 0, width: '100%', height: '100%', borderRadius: 10 },
                      loading: 'lazy',
                      referrerPolicy: 'no-referrer-when-downgrade',
                    })}
                  </View>
                )}
                <Pressable
                  onPress={() => void Linking.openURL(directions)}
                  accessibilityRole="link"
                  style={styles.line}
                >
                  <MapPin size={18} color={color.accent[400]} />
                  <Text style={[type.body, { flex: 1 }]}>{address}</Text>
                </Pressable>
              </Card>
            </>
          )}

          {d.openingHours.length > 0 && (
            <>
              <SectionTitle>{t('app.gym.hours')}</SectionTitle>
              <Card style={{ gap: 8 }}>
                {d.openingHours.map((h) => (
                  <View key={h.weekday} style={styles.hours}>
                    <Clock3
                      size={16}
                      color={h.weekday === today ? color.accent[400] : color.text.muted}
                    />
                    <Text
                      style={[
                        type.body,
                        { flex: 1, textTransform: 'capitalize' },
                        h.weekday === today && { fontFamily: fonts.bold },
                      ]}
                    >
                      {weekdayName(h.weekday, i18n.language)}
                    </Text>
                    <Text style={[type.body, h.weekday === today && { fontFamily: fonts.bold }]}>
                      {h.isClosed || !h.opensAt
                        ? t('app.gym.closed')
                        : `${h.opensAt.slice(0, 5)} - ${h.closesAt?.slice(0, 5) ?? ''}`}
                    </Text>
                  </View>
                ))}
              </Card>
            </>
          )}

          {d.photos.length > 0 && (
            <>
              <SectionTitle>{t('app.gym.photos')}</SectionTitle>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.photos}>
                  {d.photos.map((p) => (
                    <Image key={p.id} source={{ uri: p.url }} style={styles.photo} />
                  ))}
                </View>
              </ScrollView>
            </>
          )}

          {(email || phone) && (
            <>
              <SectionTitle>{t('app.gym.contact')}</SectionTitle>
              <Card style={{ gap: 12 }}>
                {phone && (
                  <Pressable
                    onPress={() => void Linking.openURL(`tel:${phone.replace(/\s/g, '')}`)}
                    accessibilityRole="link"
                    style={styles.line}
                  >
                    <Phone size={18} color={color.accent[400]} />
                    <Text style={type.body}>{phone}</Text>
                  </Pressable>
                )}
                {email && (
                  <Pressable
                    onPress={() => void Linking.openURL(`mailto:${email}`)}
                    accessibilityRole="link"
                    style={styles.line}
                  >
                    <Mail size={18} color={color.accent[400]} />
                    <Text style={type.body}>{email}</Text>
                  </Pressable>
                )}
              </Card>
            </>
          )}

          <View style={{ gap: 10, paddingTop: 6 }}>
            {isCurrent ? (
              <View style={styles.current}>
                <Check size={18} color={color.status.success} />
                <Text style={[type.body, { color: color.status.success }]}>
                  {t('app.gym.is_current')}
                </Text>
              </View>
            ) : (
              <Button label={t('app.gym.choose')} icon={Check} onPress={() => void choose('/')} />
            )}
            <Button
              label={t('app.join.cta')}
              icon={UserPlus}
              variant="secondary"
              onPress={() => void choose('/join')}
            />
            <Text style={[type.bodySm, { textAlign: 'center' }]}>{t('app.gym.choose_hint')}</Text>
          </View>
        </>
      )}
    </Screen>
  );
}

function Action({
  icon: Icon,
  label,
  onPress,
  primary,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[styles.action, primary && styles.actionPrimary]}
    >
      <Icon size={20} color={primary ? color.onAccent : color.accent[400]} />
      <Text style={[styles.actionText, primary && { color: color.onAccent }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.lg, overflow: 'hidden', aspectRatio: 16 / 10 },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  heroShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  heroText: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroName: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 27, color: '#FFFFFF' },
  heroCity: { fontFamily: fonts.medium, fontSize: 14, color: 'rgba(255,255,255,0.85)' },
  actions: { flexDirection: 'row', gap: 8 },
  action: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: radius.md,
    backgroundColor: color.bg.surface,
    borderWidth: 1,
    borderColor: color.border.subtle,
  },
  actionPrimary: { backgroundColor: color.accent[500], borderColor: color.accent[500] },
  actionText: { fontFamily: fonts.semibold, fontSize: 13, color: color.text.primary },
  map: { height: 200, borderRadius: 10, overflow: 'hidden', backgroundColor: color.bg.surface2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32 },
  hours: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  photos: { flexDirection: 'row', gap: 10 },
  photo: { width: 220, height: 150, borderRadius: radius.md, backgroundColor: color.bg.surface2 },
  current: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
});
