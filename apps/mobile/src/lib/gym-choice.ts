import type { MyClubDto } from '@grit/validation';
import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { api } from './api';
import { onClubChange, selectedClub } from './club-select';
import { useMe } from './queries';

/**
 * Has this account a gym yet? A new account is in no gym: it explores the gyms on the platform
 * (Club tab) and uses everything personal (training, food, My day, progress). It has a gym once
 * it is a member or staff somewhere, or picked one itself ("Choose this gym").
 * Until then the app shows no gym's content (no default gym's schedule, café or busy card).
 */
export function useGymChoice() {
  const me = useMe();
  const selected = useSyncExternalStore(onClubChange, selectedClub, selectedClub);
  const clubs = useQuery({
    queryKey: ['me', 'clubs'],
    queryFn: () => api.get<MyClubDto[]>('/me/clubs'),
    enabled: Boolean(me.data),
    staleTime: 5 * 60_000,
  });
  const inAGym = (clubs.data ?? []).some((c) => c.isMember || c.roles.length > 0);
  const member = Boolean(me.data?.member);
  return {
    chosen: Boolean(selected) || inAGym || member,
    /** Known for sure (avoids showing the explorer for a moment to members). */
    ready: Boolean(selected) || member || clubs.isSuccess || clubs.isError,
  };
}
