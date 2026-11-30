import { PLATFORM_NAME } from '@grit/design-tokens';
import type { MemberTabDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import {
  Bell,
  BriefcaseBusiness,
  Building2,
  CalendarPlus,
  ChevronRight,
  CircleHelp,
  FileText,
  Flame,
  IdCard,
  PackageCheck,
  LogOut,
  Mail,
  MessageCircle,
  Palette,
  Phone,
  ShieldCheck,
  type LucideIcon,
  Trophy,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useConversations } from '@/components/ConversationList';
import { LanguagePicker } from '@/components/LanguagePicker';
import { Button, Card, Screen, SectionTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { useAppMode } from '@/lib/app-mode';
import { AUTH_MODE, signOut } from '@/lib/auth';
import { themePref } from '@/lib/brand-boot';
import { useNotifications } from '@/lib/notifications';
import { clubShortName, useClub, useMe } from '@/lib/queries';
import { dirIcon } from '@/lib/rtl';
import { color, displayFont, fonts, radius, type } from '@/theme';

function Item({
  icon: Icon,
  label,
  hint,
  value,
  badge,
  to,
  onPress,
  divider,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  value?: string;
  badge?: number;
  to?: Href;
  onPress?: () => void;
  divider?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress ?? (() => to && router.push(to))}
      accessibilityRole="link"
      style={[styles.row, divider && styles.divider]}
    >
      <View style={styles.icon}>
        <Icon size={18} color={color.accent[400]} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.body}>{label}</Text>
        {hint ? <Text style={type.bodySm}>{hint}</Text> : null}
      </View>
      {value ? (
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : null}
      <ChevronRight style={dirIcon} size={18} color={color.text.muted} />
    </Pressable>
  );
}

/**
 * "More": everything except me (that is Profile): messages and tools, my gym, app settings,
 * legal, sign out. Profile holds only my own details and account.
 */
export default function MoreScreen() {
  const { t, i18n } = useTranslation();
  const me = useMe();
  const club = useClub();
  const appMode = useAppMode();
  const member = me.data?.member;
  const linked = Boolean(member);
  const unread = useNotifications().data?.unread ?? 0;
  const conversations = useConversations('/me/conversations', linked);
  const unreadMessages = (conversations.data ?? []).reduce((s, c) => s + c.unread, 0);
  const tab = useQuery({
    queryKey: ['me', 'tab'],
    queryFn: () => api.get<MemberTabDto | null>('/me/tab'),
    enabled: linked,
  });
  const openTab = (tab.data?.loans.length ?? 0) + (tab.data?.unpaidOrders.length ?? 0);
  const email = typeof club.data?.info.email === 'string' ? club.data.info.email : null;
  const phone = typeof club.data?.info.phone === 'string' ? club.data.info.phone : null;
  const gymName = member
    ? typeof club.data?.info.name === 'string'
      ? club.data.info.name
      : clubShortName(club.data)
    : t('app.more.no_gym');

  return (
    <Screen>
      <Text style={[type.display, styles.title, { fontFamily: displayFont(i18n.language) }]}>
        {t('app.more.title')}
      </Text>

      <Card style={styles.card}>
        <Item icon={Bell} label={t('app.notifications.title')} badge={unread} to="/notifications" />
        {(conversations.data?.length ?? 0) > 0 && (
          <Item
            icon={MessageCircle}
            label={t('app.chat.title')}
            badge={unreadMessages}
            to="/messages"
            divider
          />
        )}
        <Item icon={Flame} label={t('app.day.title')} to="/food-log" divider />
        {linked && (
          <Item
            icon={Trophy}
            label={t('app.leaderboard.title')}
            hint={t('app.leaderboard.row_hint')}
            to="/leaderboard"
            divider
          />
        )}
        {linked && (
          <Item
            icon={CalendarPlus}
            label={t('app.calendar.title')}
            hint={t('app.calendar.row_hint')}
            to="/calendar"
            divider
          />
        )}
      </Card>

      <SectionTitle>{t('app.more.gyms')}</SectionTitle>
      <Card style={styles.card}>
        <Item
          icon={Building2}
          label={t('app.gyms.current_gym')}
          hint={gymName}
          value={t('app.gyms.change')}
          to="/gyms"
        />
        {member && <Item icon={IdCard} label={t('app.hub.membership')} to="/membership" divider />}
        {member && (
          <Item
            icon={PackageCheck}
            label={t('app.tab.title')}
            hint={t('app.tab.row_hint')}
            badge={openTab}
            to="/tab"
            divider
          />
        )}
        {appMode.isTrainer && (
          <Item
            icon={BriefcaseBusiness}
            label={t('app.mode.row')}
            value={t(appMode.mode === 'coach' ? 'app.mode.coach_short' : 'app.mode.member_short')}
            to="/mode"
            divider
          />
        )}
        {member && phone && (
          <Item
            icon={Phone}
            label={phone}
            hint={t('app.profile.contact_club')}
            onPress={() => void Linking.openURL(`tel:${phone.replace(/\s/g, '')}`)}
            divider
          />
        )}
        {member && email && (
          <Item
            icon={Mail}
            label={email}
            onPress={() => void Linking.openURL(`mailto:${email}`)}
            divider
          />
        )}
      </Card>

      <SectionTitle>{t('app.profile.app')}</SectionTitle>
      <Card style={styles.card}>
        <Item
          icon={Palette}
          label={t('app.theme.title')}
          value={t('app.theme.' + themePref)}
          to="/appearance"
        />
        <View style={styles.divider}>
          <LanguagePicker row />
        </View>
        <Item icon={CircleHelp} label={t('app.guide.open')} to="/guide" divider />
      </Card>

      <SectionTitle>{PLATFORM_NAME}</SectionTitle>
      <Card style={styles.card}>
        <Item icon={FileText} label={t('app.legal.terms')} to="/legal/terms" />
        <Item icon={ShieldCheck} label={t('app.legal.privacy')} to="/legal/privacy" divider />
      </Card>

      <Button
        label={t('admin.nav.sign_out')}
        icon={LogOut}
        variant="ghost"
        onPress={() => void signOut()}
      />
      <Text style={styles.version}>
        {PLATFORM_NAME} {Constants.expoConfig?.version ?? ''}
        {AUTH_MODE === 'dev' ? ' · DEV' : ''}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, lineHeight: 30, paddingTop: 12 },
  card: { gap: 0, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  divider: { borderTopWidth: 1, borderTopColor: color.border.subtle },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: color.accent.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: color.accent[400],
    maxWidth: 120,
  },
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: color.accent[500],
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.bold, fontSize: 11, color: color.onAccent },
  version: {
    textAlign: 'center',
    color: color.text.muted,
    fontFamily: fonts.regular,
    fontSize: 12,
  },
});
