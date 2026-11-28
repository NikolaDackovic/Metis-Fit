-- The early sample data marked Arabic names with "[مؤقت]" ("provisional"); the other languages were
-- cleaned before. Nothing in the app may show such a marker.
update public.services set translations = replace(translations::text, '[مؤقت] ', '')::jsonb
 where strpos(translations::text, '[مؤقت]') > 0;
update public.cafe_items set translations = replace(translations::text, '[مؤقت] ', '')::jsonb
 where strpos(translations::text, '[مؤقت]') > 0;
update public.cafe_categories set translations = replace(translations::text, '[مؤقت] ', '')::jsonb
 where strpos(translations::text, '[مؤقت]') > 0;
