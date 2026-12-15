-- Keep friend-request state transitions inside the transactional RPCs.
--
-- The browser uses send_qqcross_friend_request() and
-- respond_qqcross_friend_request(); both implementations are SECURITY DEFINER
-- functions in private, exposed through authenticated public wrappers.
-- Direct table writes bypass duplicate/reverse-request checks and, on accept,
-- can change request.status without creating the reciprocal friendship rows.
--
-- Preserve participant reads while removing every client DML path.
revoke insert, update, delete
  on table public.friend_requests
  from public, anon, authenticated;

-- Fail the migration if inherited/default grants still permit writes, or if
-- the read path used by the social UI was accidentally removed.
do $$
begin
  if has_table_privilege('authenticated', 'public.friend_requests', 'INSERT')
     or has_table_privilege('authenticated', 'public.friend_requests', 'UPDATE')
     or has_table_privilege('authenticated', 'public.friend_requests', 'DELETE') then
    raise exception 'friend_requests must be RPC-write-only for authenticated clients';
  end if;

  if not has_table_privilege('authenticated', 'public.friend_requests', 'SELECT') then
    raise exception 'authenticated clients must retain friend_requests SELECT';
  end if;
end
$$;
