import { Redirect } from 'expo-router';

/**
 * Today (water, sleep, steps, mood) is now part of "My day" with the meals (/food-log). Kept as a
 * route so old links, reminders and notifications still land in the right place.
 */
export default function TodayScreen() {
  return <Redirect href="/food-log" />;
}
