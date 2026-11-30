import type { ExerciseDto } from '@grit/validation';
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, fonts, MAX_CONTENT_WIDTH, radius, type } from '@/theme';
import { ExerciseDemo } from './ExerciseDemo';

/**
 * "How is this done?" during a workout: the moving picture, the muscles and the steps, in a
 * sheet over the set table. Closed with X, a tap outside or the back gesture; nothing typed
 * in the table is lost. Uses the saved exercise library, so it works offline too.
 */
export function ExerciseInfoSheet({
  exercise,
  onClose,
}: {
  exercise: ExerciseDto | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const steps = (exercise?.instructions ?? '')
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const primary = exercise?.muscles.filter((m) => m.primary) ?? [];
  const other = exercise?.muscles.filter((m) => !m.primary) ?? [];

  return (
    <Modal visible={Boolean(exercise)} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
        {exercise && (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.handle} />
            <View style={styles.head}>
              <Text style={[type.h2, { flex: 1 }]} numberOfLines={2}>
                {exercise.name}
              </Text>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                hitSlop={8}
                style={styles.close}
              >
                <X size={20} color={color.text.primary} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>
              <ExerciseDemo images={exercise.images} name={exercise.name} />
              {(primary.length > 0 || other.length > 0) && (
                <View style={styles.chips}>
                  {primary.map((m) => (
                    <Text key={m.key} style={[styles.chip, styles.chipMain]}>
                      {m.name}
                    </Text>
                  ))}
                  {other.map((m) => (
                    <Text key={m.key} style={styles.chip}>
                      {m.name}
                    </Text>
                  ))}
                </View>
              )}
              {steps.length > 0 ? (
                <View style={{ gap: 10 }}>
                  {steps.map((s, i) => (
                    <View key={i} style={styles.step}>
                      <Text style={styles.num}>{i + 1}</Text>
                      <Text style={[type.body, { flex: 1 }]}>{s.replace(/^\d+[.)]\s*/, '')}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={type.bodySm}>{t('app.workout.info_none')}</Text>
              )}
              <Pressable
                onPress={() => {
                  onClose();
                  router.push({ pathname: '/exercises/[id]', params: { id: exercise.id } });
                }}
                accessibilityRole="link"
              >
                <Text style={styles.more}>{t('app.workout.info_more')}</Text>
              </Pressable>
            </ScrollView>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
    maxHeight: '88%',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: color.bg.surface,
    borderWidth: 1,
    borderColor: color.border.subtle,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.border.strong,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.surface2,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: color.text.secondary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.border.subtle,
    overflow: 'hidden',
  },
  chipMain: { color: color.accent[400], borderColor: color.accent[500] },
  step: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  num: {
    width: 24,
    height: 24,
    borderRadius: 12,
    textAlign: 'center',
    lineHeight: 24,
    overflow: 'hidden',
    fontFamily: fonts.bold,
    fontSize: 12,
    color: color.onAccent,
    backgroundColor: color.accent[500],
  },
  more: { fontFamily: fonts.semibold, fontSize: 14, color: color.accent[400], paddingVertical: 6 },
});
