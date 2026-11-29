import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { color } from '@/theme';
import bench from '../../assets/club/backdrop-bench.jpg';

/**
 * One photo behind the sign-in screens: a bench press in a dark gym. Darkened just enough for the
 * form to stay easy to read.
 */
export function AuthBackdrop({ children }: { children: ReactNode }) {
  return (
    <View style={styles.wrap}>
      <Image
        source={bench}
        style={styles.photo}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
      <View style={styles.shade} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: color.bg.base },
  photo: { ...StyleSheet.absoluteFill, width: '100%', height: '100%', opacity: 0.55 },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8,8,8,0.5)' },
});
