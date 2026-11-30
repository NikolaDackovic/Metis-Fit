import { router, Tabs } from 'expo-router';
import { emitTabPress } from '@/lib/tab-events';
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
} from 'lucide-react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { guideSeen } from '@/lib/guide';
import { useAppMode } from '@/lib/app-mode';
import { NAV_ICON, tabKey, useNavSection } from '@/lib/nav-section';
import { processPendingJoin } from '@/lib/join';
import { useMe } from '@/lib/queries';
import { registerForPush, usePushNavigation } from '@/lib/push';
import { refreshWebPush } from '@/lib/web-push';
import { color, fonts } from '@/theme';

/**
 * Bottom navigation with the entry QR exactly in the middle:
 *  member:  Home · Training · Health · [QR] · Club · Profile · More
 *  trainer: Work · Schedule · Messages · [QR] · Club · Profile · More
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  // Signed in from here on: register this phone for push (no-op on web / without EAS project),
  // and turn the sign-up details into the member profile.
  useEffect(() => {
    void registerForPush();
    void refreshWebPush();
    void processPendingJoin().then((created) => {
      if (created) void qc.invalidateQueries({ queryKey: ['me'] });
    });
  }, [qc]);
  usePushNavigation();
  // F15-1: the app guide once per account on this device (later from Profile).
  const userId = useMe().data?.id;
  useEffect(() => {
    if (!userId) return;
    void guideSeen(userId).then((seen) => {
      if (!seen) router.push('/guide');
    });
  }, [userId]);
  // Trainers work in "trainer mode" (Work, Schedule, Messages) or train like any member.
  const { mode, chosen, loaded, isTrainer, ready } = useAppMode();
  const coach = mode === 'coach';
  useEffect(() => {
    if (!userId || !isTrainer || !loaded || chosen) return;
    void guideSeen(userId).then((seen) => {
      if (seen) router.push('/mode');
    });
  }, [userId, isTrainer, loaded, chosen]);
  // Wait until we know member or trainer mode, so the wrong tabs never flash.
  const insets = useSafeAreaInsets();
  if (!ready) return <View style={{ flex: 1, backgroundColor: color.bg.base }} />;
  return (
    <Tabs
      // Remember the place in the menu, so screens opened from here keep it highlighted; a menu
      // tap also lets the tab screens go back to the top (lib/tab-events).
      screenListeners={({ route }) => ({
        focus: () => {
          const k = tabKey(route.name);
          if (k) useNavSection.getState().set(k);
        },
        tabPress: (e) => emitTabPress(e.target),
      })}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: color.bg.base },
        tabBarStyle: {
          backgroundColor: color.bg.surface,
          borderTopColor: color.border.subtle,
          // Room for the iPhone home indicator under the labels.
          height: 56 + Math.max(insets.bottom, 6),
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 6),
        },
        tabBarActiveTintColor: color.text.primary,
        tabBarInactiveTintColor: color.text.secondary,
        // Seven places on a 375 px phone: labels always under the icons, never cut off.
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 10 },
        tabBarItemStyle: { paddingHorizontal: 0 },
      }}
    >
      <Tabs.Screen
        name="coach"
        options={{
          href: coach ? undefined : null,
          title: t('app.tabs.coach'),
          tabBarIcon: ({ focused }) => (
            <BriefcaseBusiness
              size={NAV_ICON}
              color={focused ? color.accent[400] : color.text.secondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          href: coach ? undefined : null,
          title: t('app.tabs.schedule'),
          tabBarIcon: ({ focused }) => (
            <CalendarDays
              size={NAV_ICON}
              color={focused ? color.accent[400] : color.text.secondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          href: coach ? undefined : null,
          title: t('app.tabs.inbox'),
          tabBarIcon: ({ focused }) => (
            <MessageCircle
              size={NAV_ICON}
              color={focused ? color.accent[400] : color.text.secondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          href: coach ? null : undefined,
          title: t('app.tabs.home'),
          tabBarIcon: ({ focused }) => (
            <House size={NAV_ICON} color={focused ? color.accent[400] : color.text.secondary} />
          ),
        }}
      />
      <Tabs.Screen
        name="classes"
        options={{
          href: coach ? null : undefined,
          title: t('app.tabs.training'),
          tabBarIcon: ({ focused }) => (
            <Dumbbell size={NAV_ICON} color={focused ? color.accent[400] : color.text.secondary} />
          ),
        }}
      />
      <Tabs.Screen
        name="health"
        options={{
          href: coach ? null : undefined,
          title: t('app.tabs.health'),
          tabBarIcon: ({ focused }) => (
            <HeartPulse
              size={NAV_ICON}
              color={focused ? color.accent[400] : color.text.secondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="qr"
        options={{
          title: t('app.tabs.qr'),
          tabBarAccessibilityLabel: t('app.tabs.qr_label'),
          // The entry QR is the most used action: a raised button in the middle of the bar.
          tabBarButton: () => (
            <View style={styles.qrSlot}>
              <Pressable
                onPress={() => router.push('/card')}
                accessibilityRole="button"
                accessibilityLabel={t('app.tabs.qr_label')}
                style={({ pressed }) => [styles.qr, pressed && { opacity: 0.85 }]}
              >
                <QrCode size={28} color={color.onAccent} />
              </Pressable>
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="club"
        options={{
          title: t('app.tabs.club'),
          tabBarIcon: ({ focused }) => (
            <Building2 size={NAV_ICON} color={focused ? color.accent[400] : color.text.secondary} />
          ),
        }}
      />
      <Tabs.Screen
        name="me"
        options={{
          title: t('app.tabs.profile'),
          // Profile is its own screen (settings, account); the tab just opens it.
          tabBarButton: ({ style, children }) => (
            <Pressable
              onPress={() => router.push('/profile')}
              accessibilityRole="link"
              accessibilityLabel={t('app.tabs.profile')}
              style={style}
            >
              {children}
            </Pressable>
          ),
          tabBarIcon: () => <UserRound size={NAV_ICON} color={color.text.secondary} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: t('app.tabs.more'),
          tabBarIcon: ({ focused }) => (
            <LayoutGrid
              size={NAV_ICON}
              color={focused ? color.accent[400] : color.text.secondary}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  qrSlot: { flex: 1, alignItems: 'center' },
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
