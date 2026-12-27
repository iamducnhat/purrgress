-- This is a public catalogue lookup. Even the author gets only the public
-- subset here. The existing "mine" scope is the private library.
create function tracker_internal.author_page(body jsonb, viewer uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  page tracker_internal.hub_authors;
  posts jsonb;
begin
  if (body-'id')<>'{}' or jsonb_typeof(body->'id') is distinct from 'string' or
     body->>'id' !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
    then raise exception 'not_available'; end if;
  select * into page from tracker_internal.hub_authors where public_id=(body->>'id')::uuid;
  if not found then raise exception 'not_available'; end if;
  -- The catalogue limits a creator to 100 templates. Send summaries only.
  select jsonb_agg(tracker_internal.hub_summary(t,viewer) order by t.updated_at desc,t.id) into posts
    from tracker_internal.hub_templates t
    where t.creator=page.creator and t.access='public' and not t.held;
  if posts is null then raise exception 'not_available'; end if;
  return jsonb_build_object('id',page.public_id,'name',page.name,'bio',page.bio,'items',posts);
end $$;
revoke all on function tracker_internal.author_page(jsonb,uuid) from public,anon,authenticated;
