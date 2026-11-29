import { router, usePathname, type Href } from 'expo-router';
import {
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Dumbbell,
  LayoutGrid,
  HeartPulse,
  House,
  MessageCircle,
  QrCode,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppMode } from '@/lib/app-mode';
import { NAV_ICON, sectionFor, useNavSection, type NavKey } from '@/lib/nav-section';
import { color, fonts } from '@/theme';

/**
 * The bottom bar on screens opened from a tab (map, café, notifications...): the same places as
 * the tab bar, so moving around never needs several "back" taps.
 */
export function SubNav() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const coach = useAppMode().mode === 'coach';
  const active = sectionFor(
    usePathname(),
    useNavSection((s) => s.last),
  );
  const items: Array<{ key: NavKey; label: string; icon: LucideIcon; href: Href }> = [
    ...(coach
      ? [
          {
            key: 'coach' as const,
            label: t('app.tabs.coach'),
            icon: BriefcaseBusiness,
            href: '/(tabs)/coach' as Href,
          },
          {
            key: 'schedule' as const,
            label: t('app.tabs.schedule'),
            icon: CalendarDays,
            href: '/(tabs)/schedule' as Href,
          },
          {
            key: 'inbox' as const,
            label: t('app.tabs.inbox'),
            icon: MessageCircle,
            href: '/(tabs)/inbox' as Href,
          },
        ]
      : [
          { key: 'home' as const, label: t('app.tabs.home'), icon: House, href: '/(tabs)' as Href },
          {
            key: 'training' as const,
            label: t('app.tabs.training'),
            icon: Dumbbell,
            href: '/(tabs)/classes' as Href,
          },
          {
            key: 'health' as const,
            label: t('app.tabs.health'),
            icon: HeartPulse,
            href: '/(tabs)/health' as Href,
          },
        ]),
    { key: 'qr', label: t('app.tabs.qr'), icon: QrCode, href: '/card' },
    { key: 'club', label: t('app.tabs.club'), icon: Building2, href: '/(tabs)/club' },
    { key: 'profile', label: t('app.tabs.profile'), icon: UserRound, href: '/profile' },
    { key: 'more', label: t('app.tabs.more'), icon: LayoutGrid, href: '/(tabs)/more' },
  ];
  return (
    <View
      style={[
        styles.bar,
        { height: 56 + Math.max(insets.bottom, 6), paddingBottom: Math.max(insets.bottom, 6) },
      ]}
    >
      {items.map(({ key, label, icon: Icon, href }) =>
        key === 'qr' ? (
          <View key={key} style={styles.qrSlot}>
            <Pressable
              onPress={() => router.push(href)}
              accessibilityRole="button"
              accessibilityLabel={t('app.tabs.qr_label')}
              style={({ pressed }) => [styles.qr, pressed && { opacity: 0.85 }]}
            >
              <QrCode size={28} color={color.onAccent} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            key={key}
            onPress={() => router.navigate(href)}
            accessibilityRole="link"
            accessibilityLabel={label}
            accessibilityState={{ selected: key === active }}
            style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}
          >
            <Icon
              size={NAV_ICON}
              color={key === active ? color.accent[400] : color.text.secondary}
            />
            <Text
              style={[styles.label, key === active && { color: color.text.primary }]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </Pressable>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: color.bg.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.subtle,
    paddingTop: 6,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontFamily: fonts.semibold, fontSize: 10, color: color.text.secondary },
  qrSlot: { flex: 1, alignItems: 'center' },
  // Same size as the raised QR button of the tab bar, so it never jumps between screens.
  qr: {
    width: 58,
    height: 58,
    marginTop: -20,
    borderRadius: 29,
    backgroundColor: color.accent[500],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: color.bg.base,
    shadowColor: color.accent[500],
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
});
