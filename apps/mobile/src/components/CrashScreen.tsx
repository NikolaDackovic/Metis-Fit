import type { ErrorBoundaryProps } from 'expo-router';
import { RefreshCw, TriangleAlert } from 'lucide-react-native';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { reportCrash } from '@/lib/crash-report';
import { color, fonts } from '@/theme';

/** Shown instead of a blank screen when a screen crashes: try again, or start over from Home. */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  const { t, i18n } = useTranslation();
  useEffect(() => reportCrash(error), [error]);
  // Translations may not be loaded yet if the crash happened while starting.
  const tr = (key: string, fallback: string) => (i18n?.isInitialized ? t(key) : fallback);
  const home = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign('/');
    else void retry();
  };
  return (
    <View style={styles.screen}>
      <View style={styles.icon}>
        <TriangleAlert size={30} color={color.accent[400]} />
      </View>
      <Text style={styles.title}>{tr('app.crash.title', 'Nešto nije u redu')}</Text>
      <Text style={styles.text}>
        {tr('app.crash.text', 'Greška je prijavljena. Pokušaj ponovo ili se vrati na početnu.')}
      </Text>
      <Pressable
        onPress={() => void retry()}
        accessibilityRole="button"
        style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }]}
      >
        <RefreshCw size={18} color={color.onAccent} />
        <Text style={styles.primaryText}>{tr('common.retry', 'Pokušaj ponovo')}</Text>
      </Pressable>
      <Pressable onPress={home} accessibilityRole="button" style={styles.secondary}>
        <Text style={styles.secondaryText}>{tr('app.crash.home', 'Na početnu')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 24,
    backgroundColor: color.bg.base,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.tint,
  },
  title: { fontFamily: fonts.bold, fontSize: 20, color: color.text.primary, textAlign: 'center' },
  text: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: color.text.secondary,
    textAlign: 'center',
    maxWidth: 320,
  },
  primary: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 22,
    height: 48,
    borderRadius: 24,
    backgroundColor: color.accent[500],
  },
  primaryText: { fontFamily: fonts.semibold, fontSize: 15, color: color.onAccent },
  secondary: { paddingVertical: 10, paddingHorizontal: 16 },
  secondaryText: { fontFamily: fonts.semibold, fontSize: 14, color: color.text.secondary },
});
