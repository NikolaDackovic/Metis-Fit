import { BellRing, Share } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Button, Card } from '@/components/ui';
import { disableWebPush, enableWebPush, webPushState, type WebPushState } from '@/lib/web-push';
import { color, type } from '@/theme';

/** The current web push state, re-checked when the card asks. */
export function useWebPushState() {
  const [state, setState] = useState<WebPushState | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    void webPushState()
      .then(setState)
      .catch(() => setState('unsupported'));
  }, []);
  return [state, setState] as const;
}

/**
 * Web only: turn on notifications for this phone. On an iPhone this works for the app added to
 * the home screen, so the card explains that step first.
 */
export function WebPushCard({
  state,
  onChange,
}: {
  state: WebPushState | null;
  onChange: (s: WebPushState) => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!state || state === 'unsupported') return null;
  const run = async (fn: () => Promise<WebPushState | void>, after?: WebPushState) => {
    setBusy(true);
    setFailed(false);
    try {
      onChange((await fn()) ?? after ?? 'off');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ gap: 12 }}>
      <View style={styles.head}>
        {state === 'install' ? (
          <Share size={20} color={color.accent[400]} />
        ) : (
          <BellRing size={20} color={state === 'on' ? color.status.success : color.accent[400]} />
        )}
        <Text style={[type.h3, { flex: 1 }]}>{t('app.webpush.title')}</Text>
      </View>
      <Text style={type.bodySm}>{t(`app.webpush.${state}`)}</Text>
      {state === 'off' && (
        <Button
          label={t('app.webpush.enable')}
          loading={busy}
          onPress={() => void run(enableWebPush)}
        />
      )}
      {state === 'on' && (
        <Button
          variant="secondary"
          label={t('app.webpush.disable')}
          loading={busy}
          onPress={() => void run(disableWebPush, 'off')}
        />
      )}
      {failed && (
        <Text style={[type.bodySm, { color: color.status.danger }]}>{t('app.webpush.failed')}</Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
