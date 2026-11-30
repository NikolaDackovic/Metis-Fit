import type { MeDto } from '@grit/validation';
import { scheme } from '@/lib/brand-boot';
import {
  Montserrat_400Regular,
  Montserrat_500Medium,
  Montserrat_600SemiBold,
  Montserrat_700Bold,
  Montserrat_800ExtraBold,
} from '@expo-google-fonts/montserrat';
import { Syncopate_700Bold } from '@expo-google-fonts/syncopate';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import {
  CACHE_BUSTER,
  CACHE_MAX_AGE,
  forgetSavedData,
  queryPersister,
  shouldSaveQuery,
} from '@/lib/query-cache';
import { registerOfflineApp } from '@/lib/offline-app';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import type { i18n as I18n } from 'i18next';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { api, ApiError } from '@/lib/api';
import { googlePictureUrl, initAuth, useAuth } from '@/lib/auth';
import { NewPasswordScreen } from '@/components/auth/NewPasswordScreen';
import { applyWebHead } from '@/lib/web-head';

applyWebHead();
import { rememberBrandColors } from '@/lib/brand-boot';
import { setupI18n } from '@/lib/i18n';
import { clubShortName, useClub, useMe } from '@/lib/queries';
import { ensureOfflinePass } from '@/lib/offline-pass';
import { onlineManager, useQueryClient } from '@tanstack/react-query';
import { useWorkout } from '@/lib/workout-store';
import { setClubName } from '@grit/translations/core';
import { useTranslation } from 'react-i18next';
import { OfflineBanner } from '@/components/OfflineBanner';
import { ErrorToast } from '@/components/ErrorToast';
import { showErrorToast } from '@/lib/error-toast';
import { watchGlobalErrors } from '@/lib/crash-report';
import { color } from '@/theme';
import { loadSelectedClub, onClubChange } from '@/lib/club-select';

void SplashScreen.preventAutoHideAsync();
watchGlobalErrors();

// A crashing screen shows a way out instead of a blank page.
export { CrashScreen as ErrorBoundary } from '@/components/CrashScreen';

const queryClient = new QueryClient({
  // Actions with no error text of their own (meta.toastError) say at the bottom that they failed.
  mutationCache: new MutationCache({
    onError: (error, _v, _c, mutation) => {
      if (mutation.meta?.toastError)
        showErrorToast(error instanceof ApiError ? error.message : 'errors.internal');
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Kept (and saved on the phone) for a week, for use without internet; see lib/query-cache.
      gcTime: CACHE_MAX_AGE,
      retry: (count, error) =>
        !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
    // Without internet an action fails at once with a clear message. It is never queued and
    // sent later (a booking must not appear or happen behind the member's back).
    mutations: { networkMode: 'always' },
  },
});

/** Query client with the member's data saved on the phone (lib/query-cache) where possible. */
function CacheProvider({ children }: { children: React.ReactNode }) {
  if (!queryPersister)
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: queryPersister,
        maxAge: CACHE_MAX_AGE,
        buster: CACHE_BUSTER,
        dehydrateOptions: { shouldDehydrateQuery: shouldSaveQuery },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}

/**
 * The spare entry QR (lib/offline-pass) is fetched whenever the app is open with internet, so it
 * is already on the phone when the member reaches the gym without a connection.
 */
function SparePass() {
  const userId = useMe().data?.id;
  useEffect(() => {
    if (!userId) return;
    const refresh = () => {
      if (onlineManager.isOnline()) void ensureOfflinePass(userId);
    };
    refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    const off = onlineManager.subscribe((online) => online && refresh());
    return () => {
      sub.remove();
      off();
    };
  }, [userId]);
  return null;
}

/**
 * First sign-in with Google: the Google account photo becomes the profile photo (once, and only
 * when there is none; a photo the member sets later always wins).
 */
function GooglePhoto() {
  const me = useMe().data;
  const qc = useQueryClient();
  const needs = Boolean(me && !me.avatarUrl);
  useEffect(() => {
    if (!needs) return;
    let done = false;
    void googlePictureUrl().then(async (url) => {
      if (!url || done) return;
      const d = await api.put<MeDto>('/me/avatar/google', { url }).catch(() => null);
      if (d) qc.setQueryData(['me'], d);
    });
    return () => {
      done = true;
    };
  }, [needs, qc]);
  return null;
}

/** Keeps {{club}} in every text equal to the club name set in the admin. */
function ClubName() {
  const club = useClub();
  const { i18n } = useTranslation();
  const name = clubShortName(club.data);
  useEffect(() => {
    setClubName(i18n, name);
    void i18n.changeLanguage(i18n.language);
  }, [i18n, name]);
  // Club colors: saved for the next start (styles are created once); the web reloads now.
  const accent = club.data?.info.color_accent;
  const background = club.data?.info.color_background;
  useEffect(() => {
    if (!club.data) return;
    const changed = rememberBrandColors({
      accent: typeof accent === 'string' ? accent : undefined,
      background: typeof background === 'string' ? background : undefined,
    });
    if (changed && Platform.OS === 'web') window.location.reload();
  }, [club.data, accent, background]);
  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Montserrat_400Regular,
    Montserrat_500Medium,
    Montserrat_600SemiBold,
    Montserrat_700Bold,
    Montserrat_800ExtraBold,
    Syncopate_700Bold,
  });
  const [i18n, setI18n] = useState<I18n | null>(null);
  const status = useAuth((s) => s.status);
  const recovery = useAuth((s) => s.recovery);
  const [clubLoaded, setClubLoaded] = useState(false);

  useEffect(() => {
    void Promise.all([
      setupI18n().then(setI18n),
      initAuth(),
      loadSelectedClub().then(() => setClubLoaded(true)),
    ]);
  }, []);
  // Changing gym: nothing cached from the previous gym may stay on screen.
  useEffect(() => onClubChange(() => queryClient.clear()), []);

  const ready = fontsLoaded && i18n !== null && status !== 'loading' && clubLoaded;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // Signing out wipes every cached member query.
  useEffect(() => {
    if (status === 'signedOut') {
      queryClient.clear();
      forgetSavedData();
    }
  }, [status]);
  // Web: keep the app itself on the phone, so it opens without internet.
  useEffect(() => registerOfflineApp(), []);

  // Upload workouts recorded offline: at sign-in and whenever the app comes back to the foreground.
  useEffect(() => {
    if (status !== 'signedIn') return;
    void useWorkout.getState().sync();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void useWorkout.getState().sync();
    });
    return () => sub.remove();
  }, [status]);

  if (!ready || !i18n) return null;
  // Opened from a "reset password" email: the new password comes before anything else.
  if (recovery && status === 'signedIn')
    return (
      <I18nextProvider i18n={i18n}>
        <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
        <NewPasswordScreen />
      </I18nextProvider>
    );

  return (
    <I18nextProvider i18n={i18n}>
      <CacheProvider>
        <ClubName />
        {status === 'signedIn' && <SparePass />}
        {status === 'signedIn' && <GooglePhoto />}
        <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg.base } }}
        >
          <Stack.Protected guard={status === 'signedIn'}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="equipment/[id]" />
            <Stack.Screen name="trainers" />
            <Stack.Screen name="gyms" />
            <Stack.Screen name="membership" />
            <Stack.Screen name="explore" />
            <Stack.Screen name="profile" />
            <Stack.Screen name="pt-request" />
            <Stack.Screen name="locker" />
            <Stack.Screen name="nutrition" />
            <Stack.Screen name="food-log" />
            <Stack.Screen name="food-add" />
            <Stack.Screen name="food-new" />
            <Stack.Screen name="food-scan" options={{ presentation: 'fullScreenModal' }} />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="today" />
            <Stack.Screen name="activities" />
            <Stack.Screen name="cafe" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="join" />
            <Stack.Screen name="renew" />
            <Stack.Screen name="scan" />
            <Stack.Screen name="coach/class/[id]" />
            <Stack.Screen name="coach/client/[id]" />
            <Stack.Screen name="coach/plan/[id]" />
            <Stack.Screen name="coach/chat/[id]" />
            <Stack.Screen name="coach/availability" />
            <Stack.Screen name="trainer-slots" />
            <Stack.Screen name="calendar" />
            <Stack.Screen name="leaderboard" />
            <Stack.Screen name="progress" />
            <Stack.Screen name="tab" />
            <Stack.Screen name="appearance" />
            <Stack.Screen name="change-password" />
            <Stack.Screen
              name="mode"
              options={{
                presentation: 'fullScreenModal',
                animation: 'fade',
                gestureEnabled: false,
              }}
            />
            <Stack.Screen name="progress-photos" />
            <Stack.Screen name="legal/[doc]" />
            <Stack.Screen
              name="guide"
              options={{
                presentation: 'fullScreenModal',
                animation: 'fade',
                gestureEnabled: false,
              }}
            />
            <Stack.Screen name="messages/index" />
            <Stack.Screen name="messages/[id]" />
            <Stack.Screen name="pause" />
            <Stack.Screen name="delete-account" />
            <Stack.Screen
              name="workout/index"
              options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
            />
            <Stack.Screen name="workout/[id]" />
            <Stack.Screen name="exercises/index" />
            <Stack.Screen name="exercises/[id]" />
            <Stack.Screen name="link" options={{ presentation: 'modal' }} />
            <Stack.Screen
              name="card"
              options={{ presentation: 'fullScreenModal', animation: 'fade' }}
            />
          </Stack.Protected>
          <Stack.Protected guard={status !== 'signedIn'}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          {/* Table QR ordering: open to guests without an account. */}
          <Stack.Screen name="order/[code]" />
        </Stack>
        <OfflineBanner />
        <ErrorToast />
      </CacheProvider>
    </I18nextProvider>
  );
}
