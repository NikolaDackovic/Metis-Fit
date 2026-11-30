import { router, type Href } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  ChevronRight,
  Download,
  KeyRound,
  Link2,
  Trash2,
  UserPlus,
  type LucideIcon,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BackHeader } from '@/components/BackHeader';
import { BodyCard } from '@/components/BodyCard';
import { EditProfile } from '@/components/EditProfile';
import { ProfileDetails } from '@/components/ProfileDetails';
import { MembershipSummary } from '@/components/ProfileOverview';
import { Button, Card, ErrorNote, Screen, SectionTitle } from '@/components/ui';
import { exportMyData } from '@/lib/account';
import { ApiError } from '@/lib/api';
import { AUTH_MODE } from '@/lib/auth';
import { useMe } from '@/lib/queries';
import { dirIcon } from '@/lib/rtl';
import { color, fonts, radius, type } from '@/theme';

/** One settings row: icon in a tinted square, label (and hint), then a value and a chevron. */
function Row({
  icon: Icon,
  label,
  hint,
  value,
  onPress,
  danger,
  divider,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  value?: ReactNode;
  onPress: () => void;
  danger?: boolean;
  divider?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[styles.row, divider && styles.divider]}
    >
      <View style={[styles.icon, danger && { backgroundColor: `${color.status.danger}1A` }]}>
        <Icon size={18} color={danger ? color.status.danger : color.accent[400]} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[type.body, danger && { color: color.status.danger }]}>{label}</Text>
        {hint ? <Text style={type.bodySm}>{hint}</Text> : null}
      </View>
      {typeof value === 'string' ? <Text style={styles.value}>{value}</Text> : value}
      <ChevronRight style={dirIcon} size={18} color={color.text.muted} />
    </Pressable>
  );
}

/**
 * Profile: only me. My photo and details (editable), member number, my gym membership, my
 * current weight (last measurement), password, my data and
 * account deletion. Everything else (gym, notifications, app settings, sign out) is in More.
 */
export default function ProfileScreen() {
  const { t } = useTranslation();
  const me = useMe();
  const member = me.data?.member;
  const isStaff = (me.data?.roles.length ?? 0) > 0;
  const exp = useMutation({ mutationFn: () => exportMyData(t('app.account.export')) });
  const go = (href: Href) => () => router.push(href);

  return (
    <Screen>
      <BackHeader title={t('app.tabs.profile')} />

      {me.data && (
        <EditProfile
          me={me.data}
          subtitle={
            member
              ? `${t('app.profile.member_number')}: ${member.memberNumber}`
              : t('app.profile.not_linked')
          }
        />
      )}
      {member && <MembershipSummary />}
      {me.data && <BodyCard />}
      {me.data && <ProfileDetails me={me.data} />}

      {!member && (
        <>
          <Button label={t('app.join.cta')} icon={UserPlus} onPress={go('/join')} />
          <Button
            label={t('app.link.cta_button')}
            icon={Link2}
            variant="secondary"
            onPress={go('/link')}
          />
        </>
      )}

      {AUTH_MODE !== 'dev' && (
        <>
          <SectionTitle>{t('app.profile.account')}</SectionTitle>
          <Card style={styles.card}>
            <Row
              icon={KeyRound}
              label={t('app.auth.change_password')}
              onPress={go('/change-password')}
            />
          </Card>
        </>
      )}

      <SectionTitle>{t('app.account.privacy')}</SectionTitle>
      <Card style={styles.card}>
        <Row
          icon={Download}
          label={t('app.account.export')}
          hint={t('app.account.export_hint')}
          onPress={() => exp.mutate()}
        />
        {!isStaff && (
          <Row
            icon={Trash2}
            label={t('app.account.delete_title')}
            hint={t('app.account.delete_hint')}
            onPress={go('/delete-account')}
            danger
            divider
          />
        )}
      </Card>
      {exp.error && (
        <ErrorNote
          message={exp.error instanceof ApiError ? exp.error.message : 'errors.internal'}
        />
      )}
      {isStaff && <Text style={styles.note}>{t('app.account.staff_note')}</Text>}
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  value: { fontFamily: fonts.semibold, fontSize: 14, color: color.text.secondary },
  note: { fontFamily: fonts.regular, fontSize: 12, color: color.text.secondary },
});
