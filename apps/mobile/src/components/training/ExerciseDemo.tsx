import { Pause, Play } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { color, fonts, radius } from '@/theme';

/**
 * How the exercise is done: the start and end position shown in turn, like a short animation.
 * A tap pauses or plays. All pictures share one style (same source), so every exercise looks alike.
 */
export function ExerciseDemo({ images, name }: { images: string[]; name: string }) {
  const { t } = useTranslation();
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing || images.length < 2) return;
    const id = setInterval(() => setI((n) => (n + 1) % images.length), 1100);
    return () => clearInterval(id);
  }, [playing, images.length]);
  if (!images.length) return null;
  const Icon = playing ? Pause : Play;
  return (
    <Pressable
      onPress={() => setPlaying((p) => !p)}
      accessibilityRole="button"
      accessibilityLabel={`${name}: ${t(playing ? 'app.exercises.demo_pause' : 'app.exercises.demo_play')}`}
      style={styles.frame}
    >
      {images.map((uri, n) => (
        <Image
          key={uri}
          source={{ uri }}
          style={[styles.photo, { opacity: n === i ? 1 : 0 }]}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      ))}
      {images.length > 1 && (
        <View style={styles.bar}>
          <Text style={styles.step}>
            {t(i === 0 ? 'app.exercises.demo_start' : 'app.exercises.demo_end')}
          </Text>
          <View style={styles.btn}>
            <Icon size={14} color="#fff" />
          </View>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: 1.5,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: color.border.subtle,
  },
  photo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  bar: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  step: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  btn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
});
