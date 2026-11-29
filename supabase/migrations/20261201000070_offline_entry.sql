-- METIS FIT - 070: entries let in by the desk while the system was unreachable (offline QR,
-- docs/SECURITY.md §5b). Recorded when the desk is back online, with the time of the scan.
alter type public.attempt_source add value if not exists 'offline';
