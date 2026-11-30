import { GENDERS, TRAINING_LEVELS, type MeDto, type ProgressDto } from '@grit/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '@/lib/api';
import { clubToday } from '@/lib/format';
import { parseDecimal } from '@/lib/training';
import { uuid } from '@/lib/workout-store';
import { color, fonts, radius, type } from '@/theme';
import { ErrorNote, Field } from './ui';

/** "DD.MM.YYYY" (typed) to "YYYY-MM-DD" (stored); null when it is not a real date. */
const toIso = (v: string) => {
  const m = v.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
};
const fromIso = (iso: string | null | undefined) => (iso ? iso.split('-').reverse().join('.') : '');

/** Same limits as the API (measurementInput), so a typo is caught before saving. */
const inRange = (v: string, min: number, max: number) => {
  if (!v.trim()) return true;
  const n = parseDecimal(v);
  return n != null && n >= min && n <= max;
};

/**
 * The last step of the first-run guide: weight, height, birth date, gender and training
 * experience. Every field is optional ("I don't know" is fine): only what is filled is saved.
 * Profile fields go to the account, weight and height become the first measurement (Progress),
 * so the suggested workouts and the nutrition wizard can use them.
 */
export function useAboutYou(me: MeDto | undefined) {
  const qc = useQueryClient();
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [birth, setBirth] = useState(fromIso(me?.birthDate));
  const [gender, setGender] = useState(me?.gender ?? null);
  const [level, setLevel] = useState(me?.trainingLevel ?? null);
  // Opened again from Profile: start from the last measurement, and only a changed number
  // is saved (the API also keeps one measurement per day).
  const progress = useQuery({
    queryKey: ['me', 'progress'],
    queryFn: () => api.get<ProgressDto>('/me/progress'),
  });
  const last = progress.data?.latestMeasurement;
  const lastW = last?.weightKg ?? null;
  const lastH = last?.heightCm ?? null;
  useEffect(() => {
    if (lastW != null) setWeight((v) => v || String(lastW).replace('.', ','));
    if (lastH != null) setHeight((v) => v || String(lastH).replace('.', ','));
  }, [lastW, lastH]);

  const birthIso = birth.trim() ? toIso(birth) : null;
  const errors = {
    weight: inRange(weight, 20, 400) ? null : 'app.guide.about_check',
    height: inRange(height, 100, 250) ? null : 'app.guide.about_check',
    birth: birth.trim() && !birthIso ? 'validation.birth_date' : null,
  };
  const valid = !errors.weight && !errors.height && !errors.birth;

  const save = useMutation({
    mutationFn: async () => {
      const profile = {
        ...(birthIso && birthIso !== me?.birthDate ? { birthDate: birthIso } : {}),
        ...(gender && gender !== me?.gender ? { gender } : {}),
        ...(level && level !== me?.trainingLevel ? { trainingLevel: level } : {}),
      };
      if (Object.keys(profile).length)
        qc.setQueryData(['me'], await api.patch<MeDto>('/me', profile));
      const w = parseDecimal(weight);
      const h = parseDecimal(height);
      const newW = w != null && w !== lastW ? w : null;
      const newH = h != null && h !== lastH ? h : null;
      if (newW != null || newH != null) {
        await api.post('/me/measurements', {
          id: uuid(),
          measuredOn: clubToday(),
          weightKg: newW,
          heightCm: newH,
        });
        void qc.invalidateQueries({ queryKey: ['me', 'progress'] });
        void qc.invalidateQueries({ queryKey: ['me', 'measurements'] });
      }
    },
  });

  return {
    form: {
      weight,
      setWeight,
      height,
      setHeight,
      birth,
      setBirth,
      gender,
      setGender,
      level,
      setLevel,
    },
    errors,
    valid,
    save,
  };
}

function Chips<T extends string>({
  options,
  value,
  label,
  onChange,
}: {
  options: readonly T[];
  value: T | null;
  label: (v: T) => string;
  onChange: (v: T | null) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => (
        <Pressable
          key={o}
          // A second tap clears the choice again ("I'd rather not say").
          onPress={() => onChange(o === value ? null : o)}
          accessibilityRole="radio"
          accessibilityState={{ selected: o === value }}
          style={[styles.chip, o === value && styles.chipOn]}
        >
          <Text style={[styles.chipText, o === value && { color: color.onAccent }]}>
            {label(o)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function AboutYouForm({ about }: { about: ReturnType<typeof useAboutYou> }) {
  const { t } = useTranslation();
  const { form, errors, save } = about;
  return (
    <View style={styles.panel}>
      <View style={styles.pair}>
        <View style={styles.half}>
          <Field
            label={`${t('app.progress.m.weightKg')} (kg)`}
            value={form.weight}
            onChangeText={form.setWeight}
            keyboardType="decimal-pad"
            placeholder="75"
            maxLength={5}
            error={errors.weight}
          />
        </View>
        <View style={styles.half}>
          <Field
            label={`${t('app.progress.m.heightCm')} (cm)`}
            value={form.height}
            onChangeText={form.setHeight}
            keyboardType="decimal-pad"
            placeholder="178"
            maxLength={5}
            error={errors.height}
          />
        </View>
      </View>
      <Field
        label={t('app.profile.birth_date')}
        value={form.birth}
        onChangeText={form.setBirth}
        placeholder="15.04.1995"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        error={errors.birth}
      />
      <View style={{ gap: 6 }}>
        <Text style={type.label}>{t('app.profile.gender')}</Text>
        <Chips
          options={GENDERS}
          value={form.gender}
          label={(g) => t(`app.profile.genders.${g}`)}
          onChange={form.setGender}
        />
      </View>
      <View style={{ gap: 6 }}>
        <Text style={type.label}>{t('app.profile.level')}</Text>
        <Chips
          options={TRAINING_LEVELS}
          value={form.level}
          label={(l) => t(`app.profile.levels.${l}`)}
          onChange={form.setLevel}
        />
      </View>
      {save.error && (
        <ErrorNote
          message={save.error instanceof ApiError ? save.error.message : 'errors.internal'}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    alignSelf: 'stretch',
    gap: 14,
    padding: 16,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border.subtle,
    backgroundColor: color.bg.surface,
  },
  pair: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, minWidth: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    height: 38,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.border.subtle,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: color.accent[500], borderColor: color.accent[500] },
  chipText: { fontFamily: fonts.semibold, fontSize: 14, color: color.text.primary },
});
