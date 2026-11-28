import { useTranslation } from 'react-i18next';
import { BackHeader } from '@/components/BackHeader';
import { ProgressView } from '@/components/training/ProgressView';

/** Progress and measurements opened from Health: its own screen, so the back arrow returns there. */
export default function ProgressScreen() {
  const { t } = useTranslation();
  return <ProgressView header={<BackHeader title={t('app.hub.progress')} />} />;
}
