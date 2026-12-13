# Cloudlet Memory Engine — design proposal

Status: proposed design; not deployed.  
Branch: `cloudlet/p0-audit-baseline`  
Scope: conversation history and durable companion memory are separate data domains.

## 1. Current baseline

The current chat client stores up to 80 messages in browser `localStorage`, under a key containing the QQCross user ID. It sends at most the last eight messages to the deployed Worker for a request. No durable server-side conversation or Cloudlet memory tables were found in the repository search performed for this phase.

Consequences:
- Chat history does not reliably follow the user to another device/browser.
- Clearing browser data can remove the only copy of history.
- Local history is not the same thing as durable, selected user memory.
- Logout/account-switch behavior and local retention need explicit review.

## 2. Design goals

1. Keep conversation history and durable memory distinct.
2. Enforce per-user isolation in PostgreSQL with RLS.
3. Make user-visible memory review, edit, and deletion possible.
4. Avoid silently turning every chat message into a permanent profile fact.
5. Keep images and other large attachments out of durable memory by default.
6. Support deletion of a conversation without deleting unrelated memory.
7. Preserve a clear account-deletion cascade.
8. Keep the existing chat UI/API compatible during migration.

## 3. Proposed data model

### `cloudlet_conversations`

- `id uuid primary key`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `title text` (bounded length; optional)
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- `archived_at timestamptz`

Indexes:
- `(user_id, updated_at desc)`
- unique identity remains the UUID; every query must also enforce owner scope.

### `cloudlet_messages`

- `id uuid primary key`
- `conversation_id uuid not null references cloudlet_conversations(id) on delete cascade`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `role text not null check (role in ('user','assistant','system_notice'))`
- `content text not null` with an application-level size limit
- `sources jsonb not null default '[]'::jsonb`
- `created_at timestamptz not null default now()`

Ownership invariant: the message `user_id` must equal the parent conversation's `user_id`. Enforce this in a database trigger or an equivalent server-side insert path, not only in the browser.

Do not persist raw image data URLs in message content. If image retention is later required, use a separate private Storage object with explicit retention and authorization rules.

### `cloudlet_memories`

- `id uuid primary key`
- `user_id uuid not null references auth.users(id) on delete cascade`
- `category text not null check (category in ('project_context','interaction_preference','learning_preference','other_non_sensitive'))`
- `content text not null` with a strict length bound
- `source_conversation_id uuid references cloudlet_conversations(id) on delete set null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- `expires_at timestamptz`
- `user_confirmed_at timestamptz`
- `is_active boolean not null default true`

Memory policy:
- No passwords, tokens, government identifiers, financial account data, precise location, or other secrets.
- Do not persist sensitive health, sexuality, political, religious, or similarly sensitive personal facts as companion memory.
- Do not infer permanent traits from a single conversation.
- Memory should be explicit, reviewable, editable, and deletable by the user.
- Retrieval must be scoped to the authenticated user and only return active, non-expired records.
- A conversation deletion must not delete unrelated memory; account deletion must cascade all three data domains.

## 4. RLS and access design

Enable RLS on all three tables.

Policies should use `auth.uid() = user_id` for direct owner-scoped operations. For messages, use an `exists` check against the parent conversation and verify matching owner ID. A trigger should reject mismatched `user_id` values.

- No anonymous access.
- No cross-user SELECT, INSERT, UPDATE, or DELETE.
- Avoid broad `service_role` access from browser code.
- Server-side service-role operations must derive user identity from a verified Supabase JWT; never trust a caller-supplied user ID.
- Add database tests that attempt cross-user reads and writes and assert zero rows / permission denied.

## 5. API contract proposal

- `GET /cloudlet/conversations` — list only the authenticated user's conversations.
- `POST /cloudlet/conversations` — create a conversation.
- `GET /cloudlet/conversations/:id/messages` — fetch a bounded page after owner check.
- `POST /cloudlet/conversations/:id/messages` — append a message after owner check.
- `DELETE /cloudlet/conversations/:id` — delete one conversation and cascade its messages.
- `GET /cloudlet/memories` — list active memories for the authenticated user.
- `PATCH /cloudlet/memories/:id` — edit a memory owned by the authenticated user.
- `DELETE /cloudlet/memories/:id` — delete a memory owned by the authenticated user.

Every endpoint must validate JWT, enforce ownership, bound payload size, rate-limit writes, and return consistent errors.

## 6. Migration strategy

1. Add tables and RLS in a new migration on the isolated branch only.
2. Add SQL tests for owner isolation and cascade behavior.
3. Add Edge Function endpoints behind a feature flag.
4. Backfill no browser history automatically in the first release; offer an explicit import action if required.
5. Dual-read/dual-write only after server endpoints pass tests.
6. Switch the client to server history with local cache as a bounded convenience layer.
7. Retain a rollback path until production behavior is verified.
8. Do not deploy or apply migrations to production without explicit authorization.

## 7. Open decisions

- Conversation retention period and export format.
- Whether message history sync is enabled by default or user-controlled.
- Whether users can opt into automatic memory suggestions; suggested memories should be reviewed before durable save.
- Maximum message and conversation counts per account.
- Whether a separate Storage bucket is needed for retained images.
- UI entry points for memory review, edit, and delete.

## 8. Acceptance criteria

- Two test users cannot read or modify each other's conversations, messages, or memories.
- A message cannot be attached to another user's conversation by forging `user_id`.
- Deleting a conversation deletes its messages but leaves unrelated memories intact.
- Deleting a memory immediately removes it from future retrieval.
- Expired/inactive memories are never returned to the model.
- User identity comes from a verified JWT, not request JSON.
- Existing Worker chat continues to function while the new history path is behind a feature flag.

## 9. Environment verification and blocker

- The connected Supabase organization lists the QQCross project as `INACTIVE` at the time of this audit.
- Database introspection and migration validation were therefore not attempted; the project was not restored or otherwise modified.
- Supabase RLS guidance was checked against current documentation. The implementation must use explicit `TO authenticated` policies with owner predicates, and UPDATE must include both `USING` and `WITH CHECK`.
- Before creating a migration, confirm the project is intentionally available for development, inspect the live table/migration inventory, and reconcile names and grants. Do not apply this design directly to production.
