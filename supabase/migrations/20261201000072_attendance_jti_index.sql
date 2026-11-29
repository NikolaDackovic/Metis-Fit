-- METIS FIT - 072: entry attempts are looked up by QR code id (double scan at the desk, entries
-- sent later by an offline desk). The table grows every day, so index it.
create index if not exists attendance_jti_idx on public.attendance_attempts (jti) where jti is not null;
