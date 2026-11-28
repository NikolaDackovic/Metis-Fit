import type { MessageDto } from '@grit/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SendHorizontal } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { BackHeader } from '@/components/BackHeader';
import { ErrorNote, Screen, Skeleton } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useFormat } from '@/lib/format';
import { useVisualViewport } from '@/lib/visual-viewport';
import { color, fonts, radius, type } from '@/theme';

/** A message shown at once while it is being sent (replaced by the saved one). */
type Shown = MessageDto & { sending?: boolean };

/**
 * F14-3: one conversation (member with trainer, or trainer with client). Checks for new messages
 * every 5 seconds while open; opening it marks the other side's messages as read.
 *
 * Phones (web): the screen fits the space above the keyboard, the bottom menu is hidden, the
 * keyboard's send key sends, and a sent message appears at once.
 */
export function Chat({
  title,
  path,
  canWrite = true,
}: {
  title: string;
  /** e.g. /me/conversations/<trainerId>/messages or /admin/my-conversations/<memberId>/messages */
  path: string;
  canWrite?: boolean;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [pending, setPending] = useState<Shown | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewport = useVisualViewport();
  const q = useQuery({
    queryKey: ['chat', path],
    queryFn: () => api.get<MessageDto[]>(path),
    refetchInterval: 5000,
  });
  const send = useMutation({
    mutationFn: (body: string) => api.post<MessageDto>(path, { body }),
    onMutate: (body) => {
      setText('');
      setPending({
        id: 'sending',
        body,
        mine: true,
        createdAt: new Date().toISOString(),
        readAt: null,
        sending: true,
      } as Shown);
    },
    onSuccess: (m) => {
      qc.setQueryData<MessageDto[]>(['chat', path], (old) => [...(old ?? []), m]);
      void qc.invalidateQueries({ queryKey: ['conversations'] });
    },
    // Not sent: the text goes back into the field so nothing typed is lost.
    onError: (_e, body) => setText((cur) => cur || body),
    onSettled: () => setPending(null),
  });
  useEffect(() => {
    void qc.invalidateQueries({ queryKey: ['conversations'] });
  }, [q.data?.length, qc]);
  const toEnd = () => scroll.current?.scrollToEnd({ animated: false });
  // Keyboard opened or closed: keep the newest message in sight.
  useEffect(() => {
    const id = setTimeout(toEnd, 50);
    return () => clearTimeout(id);
  }, [viewport?.height]);

  const submit = () => {
    const body = text.trim();
    if (body && !send.isPending) send.mutate(body);
  };
  const messages: Shown[] = [...(q.data ?? []), ...(pending ? [pending] : [])];

  // On phones' web the chat is pinned to the visible area (above the keyboard).
  const frame: ViewStyle =
    viewport && Platform.OS === 'web'
      ? ({
          position: 'fixed',
          left: 0,
          right: 0,
          top: viewport.top,
          height: viewport.height,
        } as unknown as ViewStyle)
      : { flex: 1 };

  return (
    <View style={[frame, { backgroundColor: color.bg.base }]}>
      <Screen scroll={false} edges={['top', 'bottom']} nav={false}>
        <BackHeader title={title} />
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={80}
        >
          {q.isPending ? (
            <Skeleton height={240} />
          ) : (
            <ScrollView
              ref={scroll}
              style={{ flex: 1 }}
              contentContainerStyle={styles.list}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={toEnd}
              onLayout={toEnd}
            >
              {!messages.length && <Text style={styles.empty}>{t('app.chat.empty')}</Text>}
              {messages.map((m) => (
                <View
                  key={m.id}
                  style={[
                    styles.bubble,
                    m.mine ? styles.mine : styles.theirs,
                    m.sending && { opacity: 0.6 },
                  ]}
                >
                  <Text style={[styles.body, m.mine && { color: color.onAccent }]}>{m.body}</Text>
                  <Text style={[styles.time, m.mine && styles.timeMine]}>
                    {m.sending ? t('app.chat.sending') : f.dateTime(m.createdAt)}
                    {m.mine && m.readAt ? ` · ${t('app.chat.seen')}` : ''}
                  </Text>
                </View>
              ))}
            </ScrollView>
          )}
          {send.error ? (
            <ErrorNote
              message={send.error instanceof ApiError ? send.error.message : 'errors.internal'}
            />
          ) : null}
          {canWrite ? (
            <View style={styles.compose}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={t('app.chat.placeholder')}
                placeholderTextColor={color.text.muted}
                multiline
                maxLength={2000}
                style={styles.input}
                accessibilityLabel={t('app.chat.placeholder')}
                enterKeyHint="send"
                onKeyPress={(e) => {
                  // Web: Enter (the keyboard's send key) sends, Shift+Enter starts a new line.
                  const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
                  if (Platform.OS === 'web' && ev.key === 'Enter' && !ev.shiftKey) {
                    (e as unknown as { preventDefault: () => void }).preventDefault();
                    submit();
                  }
                }}
              />
              <Pressable
                onPress={submit}
                disabled={!text.trim() || send.isPending}
                accessibilityRole="button"
                accessibilityLabel={t('app.chat.send')}
                hitSlop={6}
                style={[styles.send, (!text.trim() || send.isPending) && { opacity: 0.4 }]}
              >
                <SendHorizontal size={22} color={color.onAccent} />
              </Pressable>
            </View>
          ) : (
            <Text style={styles.closed}>{t('app.chat.closed')}</Text>
          )}
        </KeyboardAvoidingView>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8, paddingVertical: 12 },
  empty: { ...type.bodySm, textAlign: 'center', paddingVertical: 24 },
  bubble: {
    maxWidth: '82%',
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 4,
  },
  mine: { alignSelf: 'flex-end', backgroundColor: color.accent[500], borderBottomRightRadius: 4 },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: color.bg.surface2,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: color.border.subtle,
  },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: color.text.primary },
  time: { fontFamily: fonts.medium, fontSize: 11, color: color.text.muted },
  timeMine: { color: 'rgba(8,8,8,0.6)', textAlign: 'right' },
  compose: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: 8 },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: color.border.subtle,
    borderRadius: radius.lg,
    backgroundColor: color.bg.surface2,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: color.text.primary,
    fontFamily: fonts.regular,
    // 16 or more: iPhone does not zoom into the field.
    fontSize: 16,
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: color.accent[500],
    alignItems: 'center',
    justifyContent: 'center',
  },
  closed: { ...type.bodySm, textAlign: 'center', paddingVertical: 12 },
});
