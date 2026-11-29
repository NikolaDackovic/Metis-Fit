-- A gym can write its own content (plans, class types, rooms, equipment, trainers, nutrition
-- examples...) in every app language, not only sr / en / ru / ar. Every translation table whose
-- locale check still lists the old four languages gets the full list.
do $$
declare
  c record;
begin
  for c in
    select con.conname, rel.relname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace ns on ns.oid = rel.relnamespace
    where ns.nspname = 'public' and con.contype = 'c'
      and pg_get_constraintdef(con.oid) like '%locale%'
      and pg_get_constraintdef(con.oid) not like '%zh%'
      and rel.relname <> 'profiles'
  loop
    execute format('alter table public.%I drop constraint %I', c.relname, c.conname);
    execute format(
      'alter table public.%I add constraint %I check (locale in (''sr'', ''en'', ''ru'', ''de'', ''es'', ''fr'', ''it'', ''ar'', ''zh''))',
      c.relname, c.conname);
  end loop;
end $$;
