import { GENDERS, TRAINING_LEVELS, type MeDto } from '@grit/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '@/lib/api';
import { AUTH_MODE, changeEmail } from '@/lib/auth';
import { useFormat } from '@/lib/format';
import { color, fonts, radius, type } from '@/theme';
import { Button, Card, ErrorNote, Field } from './ui';

/** "DD.MM.YYYY" (typed) ⇄ "YYYY-MM-DD" (stored). */
const toIso = (v: string) => {
  const m = v.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
};
const fromIso = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : '');
const ageOf = (iso: string) => {
  const b = new Date(iso);
  const n = new Date();
  const before = n < new Date(n.getFullYear(), b.getMonth(), b.getDate());
  return n.getFullYear() - b.getFullYear() - (before ? 1 : 0);
};

function Chips<T extends string>({
  options,
  value,
  label,
  onChange,
}: {
  options: readonly T[];
  value: T | null;
  label: (v: T) => string;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => (
        <Pressable
          key={o}
          onPress={() => onChange(o)}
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

/**
 * My details beyond the name: sign-in email, phone, date of birth (with age), gender and training
 * experience. Gender picks the right changing room; experience tunes the suggested workout.
 */
export function ProfileDetails({ me }: { me: MeDto }) {
  const { t } = useTranslation();
  const f = useFormat();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState(me.email ?? '');
  const [phone, setPhone] = useState(me.phone ?? '');
  const [birth, setBirth] = useState(fromIso(me.birthDate));
  const [gender, setGender] = useState(me.gender);
  const [level, setLevel] = useState(me.trainingLevel);
  const [emailSent, setEmailSent] = useState(false);
  const birthIso = birth.trim() ? toIso(birth) : null;
  const birthBad = Boolean(birth.trim()) && !birthIso;

  const save = useMutation({
    mutationFn: async () => {
      const d = await api.patch<MeDto>('/me', {
        phone: phone.trim(),
        birthDate: birthIso,
        gender,
        trainingLevel: level,
      });
      const nextEmail = email.trim().toLowerCase();
      if (nextEmail && nextEmail !== (me.email ?? '').toLowerCase()) {
        await changeEmail(nextEmail);
        setEmailSent(true);
      }
      return d;
    },
    onSuccess: (d) => {
      qc.setQueryData(['me'], d);
      void qc.invalidateQueries({ queryKey: ['me', 'lockers'] });
      setEditing(false);
    },
  });

  const rows: Array<[string, string]> = [
    [t('app.profile.email'), me.email ?? '-'],
    [t('app.profile.phone'), me.phone ?? '-'],
    [
      t('app.profile.birth_date'),
      me.birthDate
        ? `${f.date(me.birthDate, { day: 'numeric', month: 'long', year: 'numeric' })} · ${t('app.profile.age', { count: ageOf(me.birthDate) })}`
        : '-',
    ],
    [t('app.profile.gender'), me.gender ? t(`app.profile.genders.${me.gender}`) : '-'],
    [t('app.profile.level'), me.trainingLevel ? t(`app.profile.levels.${me.trainingLevel}`) : '-'],
  ];

  return (
    <Card style={{ gap: 12 }}>
      <View style={styles.head}>
        <Text style={[type.label, { flex: 1 }]}>{t('app.profile.details')}</Text>
        {!editing && (
          <Pressable
            onPress={() => setEditing(true)}
            accessibilityRole="button"
            accessibilityLabel={t('app.profile.edit')}
            hitSlop={8}
            style={styles.icon}
          >
            <Pencil size={18} color={color.text.secondary} />
          </Pressable>
        )}
      </View>
      {!editing ? (
        <>
          {rows.map(([k, v]) => (
            <View key={k} style={styles.row}>
              <Text style={[type.bodySm, styles.key]}>{k}</Text>
              <Text style={[type.body, styles.value]}>{v}</Text>
            </View>
          ))}
          {emailSent && <Text style={styles.info}>{t('app.profile.email_sent')}</Text>}
          {!me.gender && <Text style={type.bodySm}>{t('app.profile.gender_hint')}</Text>}
        </>
      ) : (
        <View style={{ gap: 14 }}>
          {AUTH_MODE !== 'dev' && (
            <Field
              label={t('app.profile.email')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              maxLength={200}
            />
          )}
          <Field
            label={t('app.profile.phone')}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            maxLength={30}
          />
          <Field
            label={t('app.profile.birth_date')}
            value={birth}
            onChangeText={setBirth}
            placeholder="15.04.1995"
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            error={birthBad ? 'validation.birth_date' : null}
          />
          <View style={{ gap: 6 }}>
            <Text style={type.label}>{t('app.profile.gender')}</Text>
            <Chips
              options={GENDERS}
              value={gender}
              label={(g) => t(`app.profile.genders.${g}`)}
              onChange={setGender}
            />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={type.label}>{t('app.profile.level')}</Text>
            <Chips
              options={TRAINING_LEVELS}
              value={level}
              label={(l) => t(`app.profile.levels.${l}`)}
              onChange={setLevel}
            />
            <Text style={type.bodySm}>{t('app.profile.level_hint')}</Text>
          </View>
          <View style={styles.buttons}>
            <View style={{ flex: 1 }}>
              <Button
                label={t('common.cancel')}
                variant="secondary"
                onPress={() => setEditing(false)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label={t('common.save')}
                loading={save.isPending}
                disabled={birthBad}
                onPress={() => save.mutate()}
              />
            </View>
          </View>
        </View>
      )}
      {save.error && (
        <ErrorNote
          message={save.error instanceof ApiError ? save.error.message : 'errors.internal'}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  key: { width: 110 },
  value: { flex: 1, flexShrink: 1 },
  info: { fontFamily: fonts.medium, fontSize: 13, color: color.status.success },
  buttons: { flexDirection: 'row', gap: 12 },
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
