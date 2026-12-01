import type { ImportMemberRow, ImportReportDto } from '@grit/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download, FileSpreadsheet, Upload, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { Card, CardHeader, PageHeader } from '@/components/ui/States';
import { toast } from '@/components/ui/Toast';
import { api, ApiError } from '@/lib/api';
import {
  buildRows,
  guessMapping,
  IMPORT_FIELDS,
  readTable,
  TEMPLATE_CSV,
  type Cell,
  type ImportField,
} from './import-parse';

/**
 * Bringing a gym's existing members in from Excel or CSV, in four steps: pick the file, check
 * the columns, check the rows (nothing is saved), import. Duplicates are skipped, a package with
 * an end date becomes a membership already paid, and every problem is shown per row.
 */
export function ImportMembersPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [body, setBody] = useState<Cell[][]>([]);
  const [mapping, setMapping] = useState<Array<ImportField | null>>([]);
  const [report, setReport] = useState<ImportReportDto | null>(null);
  const [done, setDone] = useState<ImportReportDto | null>(null);
  const [readError, setReadError] = useState<string | null>(null);

  const rows: ImportMemberRow[] = buildRows(body, mapping);
  const fail = (e: unknown) =>
    toast.error(t(e instanceof ApiError ? e.message : 'errors.internal'));
  const check = useMutation({
    mutationFn: () => api.post<ImportReportDto>('/admin/members/import', { rows, dryRun: true }),
    onSuccess: setReport,
    onError: fail,
  });
  const save = useMutation({
    mutationFn: () => api.post<ImportReportDto>('/admin/members/import', { rows, dryRun: false }),
    onSuccess: (r) => {
      setDone(r);
      void qc.invalidateQueries({ queryKey: ['members'] });
    },
    onError: fail,
  });

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReadError(null);
    setReport(null);
    setDone(null);
    try {
      const table = await readTable(file);
      const [head = [], ...rest] = table;
      const hs = head.map((h) => String(h ?? '').trim());
      if (!hs.some(Boolean) || rest.length === 0) throw new Error('empty');
      setFileName(file.name);
      setHeaders(hs);
      setBody(rest);
      setMapping(guessMapping(hs));
    } catch {
      setReadError('admin.import.read_failed');
      setFileName(null);
    }
  };

  const template = () => {
    const blob = new Blob(['\uFEFF' + TEMPLATE_CSV], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'clanovi-primer.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (done) {
    return (
      <>
        <PageHeader title={t('admin.import.title')} />
        <Card className="flex flex-col items-start gap-4 p-6">
          <CheckCircle2 className="size-10 text-status-success" aria-hidden />
          <h2 className="text-xl font-semibold">
            {t('admin.import.done', { count: done.created })}
          </h2>
          <p className="text-sm text-text-secondary">
            {t('admin.import.done_text', {
              memberships: done.memberships,
              skipped: done.duplicates + done.errors,
            })}
          </p>
          <Link
            to="/members"
            className="rounded-md bg-accent-500 px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-400"
          >
            {t('admin.import.to_members')}
          </Link>
        </Card>
      </>
    );
  }

  const shown = report?.rows.slice(0, 200) ?? [];
  return (
    <>
      <PageHeader title={t('admin.import.title')} subtitle={t('admin.import.subtitle')} />

      {/* 1. File */}
      <Card className="mb-4">
        <CardHeader title={t('admin.import.step_file')} />
        <div className="flex flex-col gap-3 p-4 text-sm">
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border-strong p-6 text-center hover:border-accent-500">
            <FileSpreadsheet className="size-8 text-accent-400" aria-hidden />
            <span className="font-semibold">{fileName ?? t('admin.import.pick')}</span>
            <span className="text-xs text-text-secondary">{t('admin.import.formats')}</span>
            <input
              type="file"
              accept=".xlsx,.csv"
              className="sr-only"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
          </label>
          {readError && <p className="text-status-danger">{t(readError)}</p>}
          <div>
            <Button
              variant="secondary"
              size="sm"
              onClick={template}
              icon={<Download className="size-4" aria-hidden />}
            >
              {t('admin.import.template')}
            </Button>
          </div>
        </div>
      </Card>

      {/* 2. Columns */}
      {headers.length > 0 && (
        <Card className="mb-4">
          <CardHeader title={t('admin.import.step_columns', { count: rows.length })} />
          <div className="grid gap-3 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {headers.map((h, i) => (
              <label key={i} className="flex flex-col gap-1">
                <span className="truncate font-semibold">{h || `#${i + 1}`}</span>
                <span className="truncate text-xs text-text-secondary">
                  {String(body.find((r) => r[i] != null && String(r[i]).trim())?.[i] ?? '')}
                </span>
                <Select
                  value={mapping[i] ?? ''}
                  onChange={(e) => {
                    const next = [...mapping];
                    const v = (e.target.value || null) as ImportField | null;
                    // A field belongs to one column only.
                    if (v) next.forEach((m, j) => m === v && (next[j] = null));
                    next[i] = v;
                    setMapping(next);
                    setReport(null);
                  }}
                >
                  <option value="">{t('admin.import.skip_column')}</option>
                  {IMPORT_FIELDS.map((f) => (
                    <option key={f} value={f}>
                      {t(`admin.import.field.${f}`)}
                    </option>
                  ))}
                </Select>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle p-4">
            <Button
              onClick={() => check.mutate()}
              loading={check.isPending}
              disabled={!rows.length}
              icon={<Users className="size-4" aria-hidden />}
            >
              {t('admin.import.check')}
            </Button>
            <span className="text-xs text-text-secondary">{t('admin.import.check_hint')}</span>
          </div>
        </Card>
      )}

      {/* 3. Check result and 4. import */}
      {report && (
        <Card>
          <CardHeader title={t('admin.import.step_check')} />
          <div className="flex flex-wrap gap-2 p-4">
            <Badge tone="success">{t('admin.import.sum_ok', { count: report.ok })}</Badge>
            <Badge tone="info">
              {t('admin.import.sum_memberships', { count: report.memberships })}
            </Badge>
            <Badge tone="neutral">{t('admin.import.sum_dup', { count: report.duplicates })}</Badge>
            <Badge tone="danger">{t('admin.import.sum_err', { count: report.errors })}</Badge>
          </div>
          {report.unknownPlans.length > 0 && (
            <p className="px-4 pb-3 text-sm text-status-warning">
              {t('admin.import.unknown_plans', { plans: report.unknownPlans.join(', ') })}
            </p>
          )}
          <div className="max-h-[28rem] overflow-auto border-t border-border-subtle">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-bg-surface text-start text-xs text-text-secondary">
                <tr>
                  <th className="p-2 text-start">#</th>
                  <th className="p-2 text-start">{t('admin.import.col_member')}</th>
                  <th className="p-2 text-start">{t('admin.import.col_status')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const src = rows[r.row - 1];
                  return (
                    <tr key={r.row} className="border-t border-border-subtle">
                      <td className="tabular p-2 text-text-muted">{r.row}</td>
                      <td className="p-2">
                        <span className="font-semibold">
                          {[src?.firstName, src?.lastName].filter(Boolean).join(' ') || '-'}
                        </span>
                        <span className="block text-xs text-text-secondary">
                          {[src?.email, src?.phone].filter(Boolean).join(' · ')}
                        </span>
                      </td>
                      <td className="p-2">
                        <Badge
                          tone={
                            r.status === 'ok'
                              ? r.reason
                                ? 'warning'
                                : 'success'
                              : r.status === 'duplicate'
                                ? 'neutral'
                                : 'danger'
                          }
                        >
                          {t(
                            r.reason ??
                              (r.membership ? 'admin.import.ok_membership' : 'admin.import.ok'),
                          )}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle p-4">
            <Button
              onClick={() => save.mutate()}
              loading={save.isPending}
              disabled={report.ok === 0}
              icon={<Upload className="size-4" aria-hidden />}
            >
              {t('admin.import.save', { count: report.ok })}
            </Button>
            <span className="text-xs text-text-secondary">{t('admin.import.save_hint')}</span>
          </div>
        </Card>
      )}
    </>
  );
}
