import { CircleAlert } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useErrorToast } from '@/lib/error-toast';
import { color, fonts } from '@/theme';

/** Bottom message for an action that did not go through (see lib/error-toast). */
export function ErrorToast() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const toast = useErrorToast();
  if (!toast) return null;
  return (
    <View
      pointerEvents="none"
      // Above the tab bar, so it never covers the menu.
      style={[styles.wrap, { bottom: insets.bottom + 92 }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
    >
      <View style={styles.pill}>
        <CircleAlert size={18} color={color.status.danger} />
        <Text style={styles.text}>
          {t(toast.message, { defaultValue: t('errors.internal') })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 60 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 420,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: color.bg.surface,
    borderWidth: 1,
    borderColor: color.status.danger,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  text: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 13, color: color.text.primary },
});
