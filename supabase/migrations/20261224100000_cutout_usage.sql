-- remove-background counts against its own monthly allowance on the free plan (_shared/claude.ts).
alter table public.usage_events drop constraint usage_events_kind_check;
alter table public.usage_events add constraint usage_events_kind_check check (kind in ('scan', 'stylist', 'import', 'cutout'));
