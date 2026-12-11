-- Cases: non-Egyptian cases store their passport number in the private national-id column.
-- Same guard as 0002, only the national-id check changes.
create or replace function public.cases_guard_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r          text;
  has_nid    boolean := new.data ? 'nationalId';
  has_front  boolean := new.data ? 'idFrontFileId';
  has_back   boolean := new.data ? 'idBackFileId';
  v_nid      text    := nullif(regexp_replace(coalesce(new.data->>'nationalId', ''), '\s', '', 'g'), '');
  v_front    text    := nullif(new.data->>'idFrontFileId', '');
  v_back     text    := nullif(new.data->>'idBackFileId', '');
begin
  if auth.uid() is not null then          -- requests from the website (SQL Editor has no auth.uid())
    r := public.cases_role();
    if r is null or r = 'viewer' then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and r = 'researcher' and exists (
         select 1 from public.cases_status st
         where st.id = new.id and coalesce(st.data->>'category', 'pending') <> 'pending') then
      raise exception 'case is locked after a decision' using errcode = '42501';
    end if;
  end if;

  -- eligibility is stored only in cases_status
  new.data := new.data - 'category' - 'statusHistory' - 'statusBy' - 'statusAt' - 'statusCode';
  -- sensitive fields never stay in "data"
  new.data := new.data - 'nationalId' - 'idFrontFileId' - 'idBackFileId';

  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    new.created_by := old.created_by;
    new.nid_last4  := old.nid_last4;
  end if;
  new.data := jsonb_set(new.data, '{createdBy}', coalesce(to_jsonb(new.created_by::text), 'null'::jsonb));

  if has_nid then
    -- Egyptians: 14-digit national ID. Other nationalities: passport number (5-20 letters/digits).
    if v_nid is not null and coalesce(nullif(new.data->>'nationality', ''), 'مصر') = 'مصر' and v_nid !~ '^[0-9]{14}
    new.nid_last4 := right(v_nid, 4);
  end if;

  if has_nid or has_front or has_back then
    insert into public.cases_private as p (case_id, national_id, id_front_file_id, id_back_file_id, updated_at)
    values (new.id, v_nid, v_front, v_back, now())
    on conflict (case_id) do update set
      national_id      = case when has_nid   then excluded.national_id      else p.national_id end,
      id_front_file_id = case when has_front then excluded.id_front_file_id else p.id_front_file_id end,
      id_back_file_id  = case when has_back  then excluded.id_back_file_id  else p.id_back_file_id end,
      updated_at       = now();
  end if;
  return new;
end $$; then
      raise exception 'national id must be 14 digits' using errcode = '22023';
    end if;
    if v_nid is not null and coalesce(nullif(new.data->>'nationality', ''), 'مصر') <> 'مصر' and v_nid !~ '^[A-Za-z0-9]{5,20}
    new.nid_last4 := right(v_nid, 4);
  end if;

  if has_nid or has_front or has_back then
    insert into public.cases_private as p (case_id, national_id, id_front_file_id, id_back_file_id, updated_at)
    values (new.id, v_nid, v_front, v_back, now())
    on conflict (case_id) do update set
      national_id      = case when has_nid   then excluded.national_id      else p.national_id end,
      id_front_file_id = case when has_front then excluded.id_front_file_id else p.id_front_file_id end,
      id_back_file_id  = case when has_back  then excluded.id_back_file_id  else p.id_back_file_id end,
      updated_at       = now();
  end if;
  return new;
end $$; then
      raise exception 'passport number must be 5-20 letters or digits' using errcode = '22023';
    end if;
    new.nid_last4 := right(v_nid, 4);
  end if;

  if has_nid or has_front or has_back then
    insert into public.cases_private as p (case_id, national_id, id_front_file_id, id_back_file_id, updated_at)
    values (new.id, v_nid, v_front, v_back, now())
    on conflict (case_id) do update set
      national_id      = case when has_nid   then excluded.national_id      else p.national_id end,
      id_front_file_id = case when has_front then excluded.id_front_file_id else p.id_front_file_id end,
      id_back_file_id  = case when has_back  then excluded.id_back_file_id  else p.id_back_file_id end,
      updated_at       = now();
  end if;
  return new;
end $$;
