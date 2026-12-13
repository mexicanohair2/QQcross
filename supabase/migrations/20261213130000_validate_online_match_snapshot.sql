-- Validate the serialized legacy puzzle snapshot before it is stored for an online match.
-- This is a structural/geometry check, not a substitute for the engine's dictionary validator.

create or replace function private.validate_qqcross_online_snapshot(p_snapshot jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $function$
declare
  v_puzzle jsonb;
  v_words jsonb;
  v_expected jsonb;
  v_clue_keys jsonb;
  v_reserved jsonb;
  v_word jsonb;
  v_cell jsonb;
  v_pair jsonb;
  v_key text;
  v_expected_key text;
  v_answer text;
  v_direction text;
  v_special text;
  v_clue_row integer;
  v_clue_col integer;
  v_row integer;
  v_col integer;
  v_dr integer;
  v_dc integer;
  v_length integer;
  v_index integer;
  v_letter text;
  v_terminal_row integer;
  v_terminal_col integer;
  v_word_keys text[] := array[]::text[];
  v_question_uses text[] := array[]::text[];
  v_question_keys text[] := array[]::text[];
  v_word_ids text[] := array[]::text[];
  v_answer_keys text[] := array[]::text[];
  v_row_index integer;
  v_distinct_word_cells integer;
  v_expected_count integer;
  v_question_count integer;
begin
  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' then
    raise exception 'Некорректный снимок сканворда';
  end if;

  v_puzzle := p_snapshot->'puzzle';
  v_expected := p_snapshot->'expected';
  if jsonb_typeof(v_puzzle) <> 'object'
     or jsonb_typeof(v_expected) <> 'object'
     or jsonb_typeof(p_snapshot->'letterBag') <> 'array' then
    raise exception 'В снимке отсутствуют обязательные данные сканворда';
  end if;

  if (v_puzzle->>'w')::integer is distinct from 8
     or (v_puzzle->>'h')::integer is distinct from 12 then
    raise exception 'Размер сканворда должен быть строго 8×12';
  end if;

  v_words := v_puzzle->'words';
  v_clue_keys := v_puzzle->'clueKeys';
  v_reserved := v_puzzle->'reservedKeys';
  if jsonb_typeof(v_words) <> 'array' or jsonb_array_length(v_words) = 0
     or jsonb_typeof(v_clue_keys) <> 'array'
     or jsonb_typeof(v_reserved) <> 'array' then
    raise exception 'Некорректная структура слов или клеток сканворда';
  end if;

  if jsonb_array_length(v_reserved) <> 1 or v_reserved->>0 <> '0,0' then
    raise exception 'Единственная зарезервированная клетка — (0,0)';
  end if;

  for v_pair in select value from jsonb_array_elements(v_clue_keys)
  loop
    if jsonb_typeof(v_pair) <> 'string' then
      raise exception 'Некорректный идентификатор вопросной клетки';
    end if;
    v_key := v_pair #>> '{}';
    if v_key !~ '^(0|[1-9][0-9]*),(0|[1-9][0-9]*)$' then
      raise exception 'Некорректная координата вопросной клетки: %', v_key;
    end if;
    v_row := split_part(v_key, ',', 1)::integer;
    v_col := split_part(v_key, ',', 2)::integer;
    if v_row < 0 or v_row > 11 or v_col < 0 or v_col > 7 or v_key = '0,0'
       or v_key = any(v_question_keys) then
      raise exception 'Вопросная клетка вне сетки или повторяется: %', v_key;
    end if;
    v_question_keys := array_append(v_question_keys, v_key);
  end loop;

  if not ('0,1' = any(v_question_keys)) then
    raise exception 'В клетке (0,1) должен находиться верхний вопросный якорь';
  end if;
  for v_row_index in 1..11 loop
    if not ((v_row_index::text || ',0') = any(v_question_keys)) then
      raise exception 'Левый столбец должен содержать вопросные клетки';
    end if;
  end loop;

  if jsonb_array_length(v_words) > 96 then
    raise exception 'Слишком много ответов для сетки 8×12';
  end if;

  for v_word in select value from jsonb_array_elements(v_words)
  loop
    if jsonb_typeof(v_word) <> 'object' then
      raise exception 'Некорректная запись ответа';
    end if;
    v_answer := v_word->>'answer';
    v_direction := v_word->>'dir';
    v_special := v_word->>'special';
    if coalesce(v_word->>'id','') = ''
       or btrim(coalesce(v_word->>'clue','')) = ''
       or v_answer is null
       or v_answer !~ '^[А-ЯЁ]{2,11}$'
       or jsonb_typeof(v_word->'cells') <> 'array' then
      raise exception 'У ответа отсутствуют ID, вопрос, русское слово или координаты';
    end if;
    if (v_word->>'id') = any(v_word_ids)
       or translate(v_answer, 'Ё', 'Е') = any(v_answer_keys) then
      raise exception 'ID и ответы в одном сканворде должны быть уникальными';
    end if;
    v_word_ids := array_append(v_word_ids, v_word->>'id');
    v_answer_keys := array_append(v_answer_keys, translate(v_answer, 'Ё', 'Е'));

    if v_direction = 'right' then
      v_dr := 0; v_dc := 1;
    elsif v_direction = 'down' then
      v_dr := 1; v_dc := 0;
    else
      raise exception 'Ответы могут идти только вправо или вниз';
    end if;

    v_length := char_length(v_answer);
    if jsonb_array_length(v_word->'cells') <> v_length
       or jsonb_typeof(v_word->'clueCell') <> 'array'
       or jsonb_array_length(v_word->'clueCell') <> 2 then
      raise exception 'Длина ответа и координаты не совпадают';
    end if;

    v_clue_row := (v_word->'clueCell'->>0)::integer;
    v_clue_col := (v_word->'clueCell'->>1)::integer;
    v_key := v_clue_row::text || ',' || v_clue_col::text;
    if v_clue_row < 0 or v_clue_row > 11 or v_clue_col < 0 or v_clue_col > 7
       or not (v_key = any(v_question_keys)) then
      raise exception 'Клетка вопроса ответа находится вне сетки или не отмечена вопросной';
    end if;
    v_question_uses := array_append(v_question_uses, v_key);

    for v_index in 1..v_length loop
      v_cell := v_word->'cells'->(v_index-1);
      if jsonb_typeof(v_cell) <> 'array' or jsonb_array_length(v_cell) <> 2 then
        raise exception 'Некорректная координата буквы в ответе';
      end if;
      v_row := (v_cell->>0)::integer;
      v_col := (v_cell->>1)::integer;
      if v_row <> v_clue_row + v_dr*v_index
         or v_col <> v_clue_col + v_dc*v_index
         or v_row < 0 or v_row > 11 or v_col < 0 or v_col > 7 then
        raise exception 'Ответ нарушает направление RIGHT/DOWN или выходит за границы сетки';
      end if;

      v_key := v_row::text || ',' || v_col::text;
      v_letter := v_expected->>v_key;
      if v_letter is null
         or char_length(v_letter) <> 1
         or translate(v_letter, 'Ё', 'Е') <> translate(substr(v_answer,v_index,1), 'Ё', 'Е') then
        raise exception 'Буква ответа не совпадает с картой ожидаемых букв';
      end if;
      v_word_keys := array_append(v_word_keys, v_key);
    end loop;

    v_terminal_row := v_clue_row + v_dr*(v_length+1);
    v_terminal_col := v_clue_col + v_dc*(v_length+1);
    if v_special = 'ELEVEN_LETTER_BOTTOM_BOUNDARY'
       and v_direction = 'down' and v_clue_row = 0 and v_clue_col = 1
       and v_length = 11 and v_terminal_row = 12 and v_terminal_col = 1 then
      null;
    elsif v_terminal_row < 0 or v_terminal_row > 11
       or v_terminal_col < 0 or v_terminal_col > 7
       or not ((v_terminal_row::text || ',' || v_terminal_col::text) = any(v_question_keys)) then
      raise exception 'Конец ответа должен находиться в вопросной клетке сетки';
    else
      v_question_uses := array_append(v_question_uses, v_terminal_row::text || ',' || v_terminal_col::text);
    end if;
  end loop;

  select count(distinct x) into v_distinct_word_cells from unnest(v_word_keys) x;
  select count(*) into v_expected_count from jsonb_object_keys(v_expected);
  if v_expected_count <> v_distinct_word_cells then
    raise exception 'Карта букв содержит незадействованные или отсутствующие клетки';
  end if;

  for v_expected_key in select key from jsonb_each(v_expected)
  loop
    if v_expected_key !~ '^(0|[1-9][0-9]*),(0|[1-9][0-9]*)$'
       or not (v_expected_key = any(v_word_keys)) then
      raise exception 'Карта ожидаемых букв содержит лишнюю или некорректную клетку';
    end if;
    v_row := split_part(v_expected_key, ',', 1)::integer;
    v_col := split_part(v_expected_key, ',', 2)::integer;
    v_letter := v_expected->>v_expected_key;
    if v_row < 0 or v_row > 11 or v_col < 0 or v_col > 7
       or v_expected_key = '0,0' or char_length(v_letter) <> 1
       or v_letter !~ '^[А-ЯЁ]' then
      raise exception 'Некорректная буква в карте сканворда';
    end if;
  end loop;

  if exists(select 1 from unnest(v_word_keys) x where x = any(v_question_keys)) then
    raise exception 'Клетка не может одновременно быть вопросом и буквой';
  end if;

  select count(*) into v_question_count from unnest(v_question_keys);
  if v_question_count + v_expected_count + 1 <> 96 then
    raise exception 'Все 96 клеток должны иметь роль: вопрос, буква или единственный угол';
  end if;

  if exists(select 1 from unnest(v_question_keys) x where not (x = any(v_question_uses))) then
    raise exception 'Обнаружена вопросная клетка без связанного ответа';
  end if;

  for v_pair in select value from jsonb_array_elements(p_snapshot->'letterBag')
  loop
    if jsonb_typeof(v_pair) <> 'string' or (v_pair #>> '{}') !~ '^[А-ЯЁ]$' then
      raise exception 'Набор букв содержит некорректный символ';
    end if;
  end loop;
end;
$function$;

-- Re-define the existing creation RPC without changing its external signature.
-- The validator rejects malformed, incomplete, non-RIGHT/DOWN snapshots before persistence.
create or replace function public.create_qqcross_match(invited_user_ids uuid[], puzzle_data jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_match uuid;
  v_friend uuid;
  v_seat integer := 2;
  v_count integer;
begin
  if v_user is null then raise exception 'Необходимо войти в аккаунт'; end if;
  if puzzle_data is null or jsonb_typeof(puzzle_data) <> 'object'
     or octet_length(puzzle_data::text) > 200000 then
    raise exception 'Некорректные данные сканворда';
  end if;

  perform private.validate_qqcross_online_snapshot(puzzle_data);

  if invited_user_ids is null or cardinality(invited_user_ids) < 1
     or cardinality(invited_user_ids) > 3 then
    raise exception 'Выбери от одного до трёх друзей';
  end if;
  select count(distinct x) into v_count from unnest(invited_user_ids) x;
  if v_count <> cardinality(invited_user_ids) or v_user = any(invited_user_ids) then
    raise exception 'В списке приглашений есть повтор или собственный аккаунт';
  end if;
  if exists(
    select 1 from unnest(invited_user_ids) x
    where not exists(
      select 1 from public.friendships f
      where (f.user_id=v_user and f.friend_id=x) or (f.user_id=x and f.friend_id=v_user)
    )
  ) then
    raise exception 'Приглашать можно только друзей';
  end if;

  insert into public.matches(host_id,player_limit,status,puzzle_snapshot)
    values(v_user,cardinality(invited_user_ids)+1,'waiting',puzzle_data)
    returning id into v_match;
  insert into public.match_players(match_id,user_id,seat,status)
    values(v_match,v_user,1,'accepted');

  foreach v_friend in array invited_user_ids loop
    insert into public.match_players(match_id,user_id,seat,status)
      values(v_match,v_friend,v_seat,'invited');
    v_seat := v_seat + 1;
  end loop;
  return v_match;
end;
$function$;

revoke all on function private.validate_qqcross_online_snapshot(jsonb) from public, anon, authenticated;
revoke all on function public.create_qqcross_match(uuid[],jsonb) from public, anon;
grant execute on function public.create_qqcross_match(uuid[],jsonb) to authenticated;
 then
      raise exception 'Некорректная буква в карте сканворда';
    end if;
  end loop;

  if exists(select 1 from unnest(v_word_keys) x where x = any(v_question_keys)) then
    raise exception 'Клетка не может одновременно быть вопросом и буквой';
  end if;

  select count(*) into v_question_count from unnest(v_question_keys);
  if v_question_count + v_expected_count + 1 <> 96 then
    raise exception 'Все 96 клеток должны иметь роль: вопрос, буква или единственный угол';
  end if;

  if exists(select 1 from unnest(v_question_keys) x where not (x = any(v_question_uses))) then
    raise exception 'Обнаружена вопросная клетка без связанного ответа';
  end if;

  for v_pair in select value from jsonb_array_elements(p_snapshot->'letterBag')
  loop
    if jsonb_typeof(v_pair) <> 'string' or (v_pair #>> '{}') !~ '^[А-ЯЁ]$' then
      raise exception 'Набор букв содержит некорректный символ';
    end if;
  end loop;
end;
$function$;

-- Re-define the existing creation RPC without changing its external signature.
-- The validator rejects malformed, incomplete, non-RIGHT/DOWN snapshots before persistence.
create or replace function public.create_qqcross_match(invited_user_ids uuid[], puzzle_data jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_match uuid;
  v_friend uuid;
  v_seat integer := 2;
  v_count integer;
begin
  if v_user is null then raise exception 'Необходимо войти в аккаунт'; end if;
  if puzzle_data is null or jsonb_typeof(puzzle_data) <> 'object'
     or octet_length(puzzle_data::text) > 200000 then
    raise exception 'Некорректные данные сканворда';
  end if;

  perform private.validate_qqcross_online_snapshot(puzzle_data);

  if invited_user_ids is null or cardinality(invited_user_ids) < 1
     or cardinality(invited_user_ids) > 3 then
    raise exception 'Выбери от одного до трёх друзей';
  end if;
  select count(distinct x) into v_count from unnest(invited_user_ids) x;
  if v_count <> cardinality(invited_user_ids) or v_user = any(invited_user_ids) then
    raise exception 'В списке приглашений есть повтор или собственный аккаунт';
  end if;
  if exists(
    select 1 from unnest(invited_user_ids) x
    where not exists(
      select 1 from public.friendships f
      where (f.user_id=v_user and f.friend_id=x) or (f.user_id=x and f.friend_id=v_user)
    )
  ) then
    raise exception 'Приглашать можно только друзей';
  end if;

  insert into public.matches(host_id,player_limit,status,puzzle_snapshot)
    values(v_user,cardinality(invited_user_ids)+1,'waiting',puzzle_data)
    returning id into v_match;
  insert into public.match_players(match_id,user_id,seat,status)
    values(v_match,v_user,1,'accepted');

  foreach v_friend in array invited_user_ids loop
    insert into public.match_players(match_id,user_id,seat,status)
      values(v_match,v_friend,v_seat,'invited');
    v_seat := v_seat + 1;
  end loop;
  return v_match;
end;
$function$;

revoke all on function private.validate_qqcross_online_snapshot(jsonb) from public, anon, authenticated;
revoke all on function public.create_qqcross_match(uuid[],jsonb) from public, anon;
grant execute on function public.create_qqcross_match(uuid[],jsonb) to authenticated;
 then
      raise exception 'Некорректная буква в карте сканворда';
    end if;
  end loop;

  if exists(select 1 from unnest(v_word_keys) x where x = any(v_question_keys)) then
    raise exception 'Клетка не может одновременно быть вопросом и буквой';
  end if;

  select count(*) into v_question_count from unnest(v_question_keys);
  if v_question_count + v_expected_count + 1 <> 96 then
    raise exception 'Все 96 клеток должны иметь роль: вопрос, буква или единственный угол';
  end if;

  if exists(select 1 from unnest(v_question_keys) x where not (x = any(v_question_uses))) then
    raise exception 'Обнаружена вопросная клетка без связанного ответа';
  end if;

  for v_pair in select value from jsonb_array_elements(p_snapshot->'letterBag')
  loop
    if jsonb_typeof(v_pair) <> 'string' or (v_pair #>> '{}') !~ '^[А-ЯЁ]$' then
      raise exception 'Набор букв содержит некорректный символ';
    end if;
  end loop;
end;
$function$;

-- Re-define the existing creation RPC without changing its external signature.
-- The validator rejects malformed, incomplete, non-RIGHT/DOWN snapshots before persistence.
create or replace function public.create_qqcross_match(invited_user_ids uuid[], puzzle_data jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_match uuid;
  v_friend uuid;
  v_seat integer := 2;
  v_count integer;
begin
  if v_user is null then raise exception 'Необходимо войти в аккаунт'; end if;
  if puzzle_data is null or jsonb_typeof(puzzle_data) <> 'object'
     or octet_length(puzzle_data::text) > 200000 then
    raise exception 'Некорректные данные сканворда';
  end if;

  perform private.validate_qqcross_online_snapshot(puzzle_data);

  if invited_user_ids is null or cardinality(invited_user_ids) < 1
     or cardinality(invited_user_ids) > 3 then
    raise exception 'Выбери от одного до трёх друзей';
  end if;
  select count(distinct x) into v_count from unnest(invited_user_ids) x;
  if v_count <> cardinality(invited_user_ids) or v_user = any(invited_user_ids) then
    raise exception 'В списке приглашений есть повтор или собственный аккаунт';
  end if;
  if exists(
    select 1 from unnest(invited_user_ids) x
    where not exists(
      select 1 from public.friendships f
      where (f.user_id=v_user and f.friend_id=x) or (f.user_id=x and f.friend_id=v_user)
    )
  ) then
    raise exception 'Приглашать можно только друзей';
  end if;

  insert into public.matches(host_id,player_limit,status,puzzle_snapshot)
    values(v_user,cardinality(invited_user_ids)+1,'waiting',puzzle_data)
    returning id into v_match;
  insert into public.match_players(match_id,user_id,seat,status)
    values(v_match,v_user,1,'accepted');

  foreach v_friend in array invited_user_ids loop
    insert into public.match_players(match_id,user_id,seat,status)
      values(v_match,v_friend,v_seat,'invited');
    v_seat := v_seat + 1;
  end loop;
  return v_match;
end;
$function$;

revoke all on function private.validate_qqcross_online_snapshot(jsonb) from public, anon, authenticated;
revoke all on function public.create_qqcross_match(uuid[],jsonb) from public, anon;
grant execute on function public.create_qqcross_match(uuid[],jsonb) to authenticated;
 then
      raise exception 'Некорректная буква в карте сканворда';
    end if;
  end loop;

  if exists(select 1 from unnest(v_word_keys) x where x = any(v_question_keys)) then
    raise exception 'Клетка не может одновременно быть вопросом и буквой';
  end if;

  select count(*) into v_question_count from unnest(v_question_keys);
  if v_question_count + v_expected_count + 1 <> 96 then
    raise exception 'Все 96 клеток должны иметь роль: вопрос, буква или единственный угол';
  end if;

  if exists(select 1 from unnest(v_question_keys) x where not (x = any(v_question_uses))) then
    raise exception 'Обнаружена вопросная клетка без связанного ответа';
  end if;

  for v_pair in select value from jsonb_array_elements(p_snapshot->'letterBag')
  loop
    if jsonb_typeof(v_pair) <> 'string' or (v_pair #>> '{}') !~ '^[А-ЯЁ]$' then
      raise exception 'Набор букв содержит некорректный символ';
    end if;
  end loop;
end;
$function$;

-- Re-define the existing creation RPC without changing its external signature.
-- The validator rejects malformed, incomplete, non-RIGHT/DOWN snapshots before persistence.
create or replace function public.create_qqcross_match(invited_user_ids uuid[], puzzle_data jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_match uuid;
  v_friend uuid;
  v_seat integer := 2;
  v_count integer;
begin
  if v_user is null then raise exception 'Необходимо войти в аккаунт'; end if;
  if puzzle_data is null or jsonb_typeof(puzzle_data) <> 'object'
     or octet_length(puzzle_data::text) > 200000 then
    raise exception 'Некорректные данные сканворда';
  end if;

  perform private.validate_qqcross_online_snapshot(puzzle_data);

  if invited_user_ids is null or cardinality(invited_user_ids) < 1
     or cardinality(invited_user_ids) > 3 then
    raise exception 'Выбери от одного до трёх друзей';
  end if;
  select count(distinct x) into v_count from unnest(invited_user_ids) x;
  if v_count <> cardinality(invited_user_ids) or v_user = any(invited_user_ids) then
    raise exception 'В списке приглашений есть повтор или собственный аккаунт';
  end if;
  if exists(
    select 1 from unnest(invited_user_ids) x
    where not exists(
      select 1 from public.friendships f
      where (f.user_id=v_user and f.friend_id=x) or (f.user_id=x and f.friend_id=v_user)
    )
  ) then
    raise exception 'Приглашать можно только друзей';
  end if;

  insert into public.matches(host_id,player_limit,status,puzzle_snapshot)
    values(v_user,cardinality(invited_user_ids)+1,'waiting',puzzle_data)
    returning id into v_match;
  insert into public.match_players(match_id,user_id,seat,status)
    values(v_match,v_user,1,'accepted');

  foreach v_friend in array invited_user_ids loop
    insert into public.match_players(match_id,user_id,seat,status)
      values(v_match,v_friend,v_seat,'invited');
    v_seat := v_seat + 1;
  end loop;
  return v_match;
end;
$function$;

revoke all on function private.validate_qqcross_online_snapshot(jsonb) from public, anon, authenticated;
revoke all on function public.create_qqcross_match(uuid[],jsonb) from public, anon;
grant execute on function public.create_qqcross_match(uuid[],jsonb) to authenticated;
