import { router } from 'expo-router';
import {
  Building2,
  Coffee,
  IdCard,
  KeyRound,
  Map,
  MessageCircle,
  UserRoundCheck,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { ClubGallery } from '@/components/ClubGallery';
import { ClubInfoCard } from '@/components/ClubInfoCard';
import { GymDirectory } from '@/components/GymDirectory';
import { AllGymsMap } from '@/components/GymsMap';
import { useConversations } from '@/components/ConversationList';
import { HubTile } from '@/components/HubTile';
import { RecentVisits } from '@/components/RecentVisits';
import { Screen, SectionTitle, Skeleton } from '@/components/ui';
import { useFormat } from '@/lib/format';
import { useGymChoice } from '@/lib/gym-choice';
import { clubShortName, currentMembership, useClub, useMe, useMyMemberships } from '@/lib/queries';
import { displayFont, type } from '@/theme';

/**
 * "Club": about the gym first (hours, contact, photos), then my membership and payments, the
 * café, the map and machines, trainers and my locker.
 */
export default function ClubScreen() {
  const { t, i18n } = useTranslation();
  const f = useFormat();
  const club = useClub();
  const me = useMe();
  const linked = Boolean(me.data?.member);
  const current = currentMembership(useMyMemberships().data);
  const choice = useGymChoice();
  const conversations = useConversations('/me/conversations', linked);
  const unread = (conversations.data ?? []).reduce((s, c) => s + c.unread, 0);
  const membershipText = current
    ? current.endDate
      ? `${current.planName} · ${t('app.hub.valid_until', {
          date: f.date(current.endDate, { day: 'numeric', month: 'short' }),
        })}`
      : current.planName
    : t('app.hub.membership_text');

  // No gym yet: explore the gyms on the platform instead of showing one gym's content.
  if (!choice.chosen) {
    return (
      <Screen>
        <Text style={[type.display, styles.title, { fontFamily: displayFont(i18n.language) }]}>
          {t('app.gyms.title')}
        </Text>
        <Text style={type.bodySm}>{t('app.gym.explore_intro')}</Text>
        {choice.ready ? <GymDirectory /> : <Skeleton height={200} />}
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={[type.display, styles.title, { fontFamily: displayFont(i18n.language) }]}>
        {clubShortName(club.data)}
      </Text>
      {/* About the gym first (hours, address, photos), then everything you do here. */}
      <SectionTitle>{t('app.hub.about')}</SectionTitle>
      <ClubInfoCard />
      <ClubGallery />

      <View style={styles.list}>
        <HubTile
          icon={IdCard}
          title={t('app.hub.membership')}
          text={linked ? membershipText : t('app.hub.membership_text')}
          onPress={() => router.push(linked ? '/membership' : '/join')}
        />
        {(conversations.data?.length ?? 0) > 0 && (
          <HubTile
            icon={MessageCircle}
            title={unread ? `${t('app.chat.title')} (${unread})` : t('app.chat.title')}
            text={t('app.chat.member_hint')}
            onPress={() => router.push('/messages')}
          />
        )}
        <HubTile
          icon={Coffee}
          title={t('app.hub.cafe')}
          text={t('app.hub.cafe_text')}
          onPress={() => router.push('/cafe')}
        />
        <HubTile
          icon={Map}
          title={t('app.hub.map')}
          text={t('app.hub.map_text')}
          onPress={() => router.push('/explore')}
        />
        <HubTile
          icon={UserRoundCheck}
          title={t('app.hub.trainers')}
          text={t('app.hub.trainers_text')}
          onPress={() => router.push('/trainers')}
        />
        {linked && (
          <HubTile
            icon={KeyRound}
            title={t('app.hub.locker')}
            text={t('app.hub.locker_text')}
            onPress={() => router.push('/locker')}
          />
        )}
        <HubTile
          icon={Building2}
          title={t('app.hub.gyms')}
          text={t('app.hub.gyms_text')}
          onPress={() => router.push('/gyms')}
        />
      </View>

      {linked && <RecentVisits />}

      {/* Every gym that uses the app, as pins (a tap opens the gym's page). */}
      <SectionTitle>{t('app.gym.map_title')}</SectionTitle>
      <AllGymsMap />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, lineHeight: 30, paddingTop: 12 },
  list: { gap: 10 },
});
