import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NutritionPlanDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { api } from '@/lib/api';
import { localDay } from '@/lib/food';
import { useMe } from '@/lib/queries';
import { color, fonts, radius, type } from '@/theme';
import { Card } from './ui';

const COLS = 12;
const ROWS = 5;
const DONE_SHARE = 0.55;
const KEY = 'metis.scratch';
const GENERAL = Array.from({ length: 12 }, (_, i) => `g${i + 1}`);
const LOSE = Array.from({ length: 9 }, (_, i) => `l${i + 1}`);
const GAIN = Array.from({ length: 9 }, (_, i) => `m${i + 1}`);

/** Same number for the same person and day, so the message does not change between visits. */
function pick(seed: string, n: number) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return (h >>> 0) % n;
}

/**
 * "Scratch to reveal" on Home: one motivating line a day, in the app language. With a goal in
 * the nutrition plan the lines lean that way (losing weight or building muscle). Scratched with a
 * finger on a grid of small tiles (works on the web and in the app), or opened with the button.
 * Once revealed it stays open until tomorrow.
 */
export function ScratchCard() {
  const { t } = useTranslation();
  const me = useMe().data;
  const today = localDay(new Date());
  const plan = useQuery({
    queryKey: ['me', 'nutrition-plans', 'latest'],
    queryFn: () => api.get<NutritionPlanDto | null>('/me/nutrition-plans/latest'),
    enabled: Boolean(me),
    staleTime: 30 * 60_000,
  });
  const goal = plan.data?.input.goal;
  const msgKey = useMemo(() => {
    const pool =
      goal === 'lose' ? [...GENERAL, ...LOSE] : goal === 'gain' ? [...GENERAL, ...GAIN] : GENERAL;
    return pool[pick(`${today}:${me?.id ?? ''}`, pool.length)]!;
  }, [goal, today, me?.id]);

  const [cleared, setCleared] = useState<boolean[]>(() => Array(COLS * ROWS).fill(false));
  const [revealed, setRevealed] = useState(false);
  const box = useRef<ComponentRef<typeof View>>(null);
  const frame = useRef({ x: 0, y: 0, w: 1, h: 1 });

  useEffect(() => {
    void AsyncStorage.getItem(KEY)
      .then((v) => v === today && setRevealed(true))
      .catch(() => undefined);
  }, [today]);

  const reveal = () => {
    setRevealed(true);
    void AsyncStorage.setItem(KEY, today).catch(() => undefined);
  };

  const measure = () =>
    box.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
      frame.current = { x, y, w: w || 1, h: h || 1 };
    });

  const scratchAt = (e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    const f = frame.current;
    const cx = Math.floor(((pageX - f.x) / f.w) * COLS);
    const cy = Math.floor(((pageY - f.y) / f.h) * ROWS);
    setCleared((prev) => {
      let changed = false;
      const next = prev.slice();
      // A finger is wider than one tile: clear the tile and its neighbours.
      for (let dx = -1; dx <= 1; dx += 1)
        for (let dy = -1; dy <= 1; dy += 1) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
          const i = y * COLS + x;
          if (!next[i]) {
            next[i] = true;
            changed = true;
          }
        }
      if (!changed) return prev;
      if (next.filter(Boolean).length / next.length >= DONE_SHARE) reveal();
      return next;
    });
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          measure();
          scratchAt(e);
        },
        onPanResponderMove: (e) => scratchAt(e),
      }),
    // Built once: it reads the latest frame through a ref and updates state with setters.
    [],
  );

  return (
    <Card style={{ gap: 10 }}>
      <View style={styles.head}>
        <Sparkles size={18} color={color.accent[400]} />
        <Text style={[type.label, { flex: 1 }]}>{t('app.scratch.title')}</Text>
        {!revealed && (
          <Pressable onPress={reveal} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.link}>{t('app.scratch.reveal')}</Text>
          </Pressable>
        )}
      </View>
      <View
        ref={box}
        onLayout={measure}
        style={[styles.area, Platform.OS === 'web' && ({ userSelect: 'none' } as object)]}
        accessibilityLabel={revealed ? t(`app.scratch.msgs.${msgKey}`) : t('app.scratch.hint')}
      >
        <Text style={styles.message}>{t(`app.scratch.msgs.${msgKey}`)}</Text>
        {!revealed && (
          <View
            {...pan.panHandlers}
            // The page must not scroll while scratching (web).
            style={[styles.overlay, Platform.OS === 'web' && ({ touchAction: 'none' } as object)]}
          >
            {cleared.map((c, i) => (
              <View
                key={i}
                style={[
                  styles.tile,
                  { opacity: c ? 0 : 1 },
                  (Math.floor(i / COLS) + i) % 2 === 0 && styles.tileAlt,
                ]}
              />
            ))}
            {/* Gone at the first scratch, so it never overlaps the message underneath. */}
            {!cleared.some(Boolean) && (
              <View pointerEvents="none" style={styles.hintWrap}>
                <Text style={styles.hint}>{t('app.scratch.hint')}</Text>
              </View>
            )}
          </View>
        )}
      </View>
      {revealed && <Text style={type.bodySm}>{t('app.scratch.tomorrow')}</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  link: { fontFamily: fonts.semibold, fontSize: 13, color: color.accent[400] },
  area: {
    minHeight: 120,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: color.accent.tint,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  message: {
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 25,
    color: color.text.primary,
    textAlign: 'center',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tile: { width: `${100 / COLS}%`, height: `${100 / ROWS}%`, backgroundColor: color.accent[500] },
  tileAlt: { backgroundColor: color.accent[600] },
  hintWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  hint: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: color.onAccent,
    textAlign: 'center',
  },
});
