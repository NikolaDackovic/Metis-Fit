import { router } from 'expo-router';
import { Building2, Link2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';
import { color, type } from '@/theme';
import { Button, Card } from './ui';

/**
 * No gym yet: one card that leads to the gyms on the platform (Club tab), or links a membership
 * the member already has with the code from reception. `text` says what a gym would add here.
 */
export function ChooseGymCard({ text }: { text?: string }) {
  const { t } = useTranslation();
  return (
    <Card style={styles.card}>
      <Building2 size={26} color={color.accent[400]} />
      <Text style={type.h2}>{t('app.gym.choose_title')}</Text>
      <Text style={type.bodySm}>{text ?? t('app.gym.choose_text')}</Text>
      <Button
        label={t('app.gyms.find')}
        icon={Building2}
        onPress={() => router.push('/(tabs)/club')}
      />
      <Button
        label={t('app.link.cta_button')}
        icon={Link2}
        variant="secondary"
        onPress={() => router.push('/link')}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
});
