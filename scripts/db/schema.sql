-- Sessions and records become real rows; items and payors stay as JSON
-- sub-documents on the record, unchanged in shape from the TypeScript types.
-- Nothing in the app queries an item or a payor independently of its parent
-- record, so splitting those out would add tables for no query benefit.

create table if not exists users (
  id         text primary key,          -- Clerk user id
  created_at timestamptz not null default now()
);

-- Null means the onboarding tour has not been finished or skipped yet. A real
-- column rather than an inferred proxy like "has no sessions", so it follows
-- the account across devices and cannot be re-triggered by deleting data.
alter table users add column if not exists onboarded_at timestamptz;

-- The name the user goes by in their groups, tidied and title-cased by the
-- app. Collection matches it against each session's members to work out which
-- one is the user. Null means not set yet.
alter table users add column if not exists display_name text;

-- Other names the user goes by in some groups ("Pao" for "Paolo"), tidied
-- like display_name, deduplicated and sorted by the app. Collection matches
-- them only when display_name matches no member. Null means none, as does
-- an empty array.
alter table users add column if not exists nicknames text[];

-- The newest "What's new" the account has seen, as a release number. Null
-- means none. Finishing or skipping the tour sets it too, so new accounts
-- never see one.
alter table users add column if not exists whats_new_version integer;

-- When the account answered Collection's one-time "Already settled?"
-- question. Null means it hasn't been answered yet.
alter table users add column if not exists already_settled_answered_at timestamptz;

-- When the account first started the Expenses guide ("Logging expenses") from any
-- way in, or declined its once-only offer. Null means neither yet, so the offer is
-- still due. The onboarding PUT with no body never sets it.
alter table users add column if not exists expenses_guide_seen_at timestamptz;

-- The same for the Collection guide ("Tracking payments").
alter table users add column if not exists collection_guide_seen_at timestamptz;

create table if not exists expense_sessions (
  id         text primary key,          -- keeps the existing "session_xxx" ids
  user_id    text not null references users (id) on delete cascade,
  status     text not null check (status in ('draft', 'closed')),
  created_at timestamptz not null default now(),
  closed_at  timestamptz,
  members    jsonb not null default '[]'::jsonb
);

create index if not exists expense_sessions_user_id_idx on expense_sessions (user_id);

-- The name the user gave the session, if any. Null means unnamed, and the app
-- titles it by its dates instead. Length is enforced by the app's parser
-- rather than a check constraint, so the limit can change without a migration.
alter table expense_sessions add column if not exists name text;

-- When the session was last opened or changed: the moment the user acted,
-- capped at the server's clock, and never moved backwards. Home lists drafts
-- by it. Null means no activity recorded yet; the app then falls back to the
-- latest purchase or the creation time, so nothing needs backfilling.
alter table expense_sessions add column if not exists activity_at timestamptz;

-- Which member the user said they are in this finished session. Null means no
-- pick, and Collection falls back to matching the profile name. The empty
-- string means "I'm not in this session", which can't collide with a member
-- because a member name is never empty.
alter table expense_sessions add column if not exists me text;

-- True once a Hati with Collection finished the session. A finished session
-- without it was finished before Collection, which is what decides whether
-- it can be marked as already settled. It is never set back once true.
alter table expense_sessions add column if not exists finished_with_collection boolean;

-- The finished session's private invite token: 128 random bits from the
-- server, base64url (22 characters). Null until the organizer first asks for
-- the link; Reset replaces it, so the old link stops working at once. Drafts
-- never get one.
alter table expense_sessions add column if not exists invite_token text;

create unique index if not exists expense_sessions_invite_token_idx
  on expense_sessions (invite_token) where invite_token is not null;

-- The date the organizer asked everyone to pay by: a calendar day with no time or time zone, so
-- every screen shows the same day wherever it is read. Null means none, which is what every
-- existing session has. Only the save that finishes the session writes it; nothing changes it
-- after that.
alter table expense_sessions add column if not exists due_date date;

create table if not exists purchase_records (
  id         text primary key,          -- keeps the existing "rec_xxx" ids
  session_id text not null references expense_sessions (id) on delete cascade,
  date       date not null,             -- a real date, where the blob held a string
  payor_mode text not null check (payor_mode in ('single', 'multiple')),
  payors     jsonb not null,
  items      jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists purchase_records_session_date_idx
  on purchase_records (session_id, date);

-- Payments recorded against a finished session's settlement lines. Keyed by the
-- pair, not by who the user is, so changing the pick never moves a payment.
-- Whole centavos: exact, and the driver returns an integer as a JS number,
-- where numeric would come back as a string.
create table if not exists session_payments (
  id           text primary key,          -- client-minted "pay_xxx", so a retry is idempotent
  session_id   text not null references expense_sessions (id) on delete cascade,
  debtor       text not null,
  creditor     text not null,
  amount_cents integer not null check (amount_cents > 0),
  created_at   timestamptz not null default now()
);

create index if not exists session_payments_session_id_idx on session_payments (session_id);

-- Accounts that joined someone else's finished session as one of its members.
-- One member per account per session (the key), and one account per member
-- (the unique index). The organizer is never a row here.
create table if not exists session_participants (
  session_id text not null references expense_sessions (id) on delete cascade,
  user_id    text not null references users (id) on delete cascade,
  member     text not null,
  joined_at  timestamptz not null default now(),
  primary key (session_id, user_id)
);

create unique index if not exists session_participants_member_idx
  on session_participants (session_id, member);

create index if not exists session_participants_user_id_idx on session_participants (user_id);

-- A joined debtor's "I've paid", waiting for the creditor (or the organizer)
-- to confirm or decline it. Kept apart from session_payments, which holds
-- confirmed money only, so no existing total or check ever counts a claim.
-- Confirming moves it into session_payments under the same id. Unused until
-- PR 2; created now so the shared database is altered once.
create table if not exists payment_claims (
  id           text primary key,          -- client-minted "pay_xxx"; becomes the payment's id on confirm
  session_id   text not null references expense_sessions (id) on delete cascade,
  debtor       text not null,
  creditor     text not null,
  amount_cents integer not null check (amount_cents > 0),
  claimed_by   text not null references users (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'declined')),
  created_at   timestamptz not null default now(),
  decided_at   timestamptz
);

create index if not exists payment_claims_session_id_idx on payment_claims (session_id);

-- The account's own payment methods (F3): a JSON array of 0 to 3 methods, validated by
-- src/lib/payMethods.ts. The order is the preference, so the first is the preferred one and no
-- flag or constraint is needed to keep exactly one. Methods are always read and replaced as a set,
-- which is why they are a sub-document on the row rather than a table. Null means none, as does [].
alter table users add column if not exists pay_methods jsonb;

-- The account's personal add-me link token (F4): 128 random bits from the server, base64url (22
-- characters), like invite_token. Null until the account first asks for its link; Reset replaces
-- it, so the old link stops working at once.
alter table users add column if not exists friend_token text;

create unique index if not exists users_friend_token_idx
  on users (friend_token) where friend_token is not null;

-- The receivers' payment details as the SOA prints them (F1): a JSON array of
-- { member, methods }, receivers only, in Net Balances order. Only the save that finishes the
-- session writes it, and nothing changes it after, as with due_date. Null means the session was
-- finished before 0.14.0, or finished with no details for anyone; nothing is backfilled.
alter table expense_sessions add column if not exists pay_to jsonb;

-- An account's private saved contacts: people who aren't on Hati, with their payment details (F3).
-- No other account ever reads, matches against or changes them.
create table if not exists contacts (
  id         text primary key,          -- client-minted "ct_xxx", so a retried save is idempotent
  user_id    text not null references users (id) on delete cascade,
  name       text not null,             -- tidied as a profile name is
  nicknames  text[] not null default '{}',
  methods    jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contacts_user_id_idx on contacts (user_id);

-- One contact per name per account, ignoring case.
create unique index if not exists contacts_user_name_idx on contacts (user_id, lower(name));

-- One row per pair of accounts (F4): a request, then a friendship. Removing a friend deletes the
-- row, so the pair starts again from nothing. The unique index on the unordered pair makes A->B and
-- B->A impossible at once.
create table if not exists friendships (
  id           text primary key,        -- server-minted "fr_xxx"; the only handle a client holds
  requester_id text not null references users (id) on delete cascade,
  addressee_id text not null references users (id) on delete cascade,
  status       text not null default 'pending'
                 check (status in ('pending', 'accepted', 'declined')),
  created_at   timestamptz not null default now(),
  decided_at   timestamptz,
  check (requester_id <> addressee_id)
);

create unique index if not exists friendships_pair_idx
  on friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists friendships_requester_idx on friendships (requester_id);

create index if not exists friendships_addressee_idx on friendships (addressee_id);

-- In-app notifications (F2), written in the same transaction as the action that causes them.
-- `type` has no check constraint, unlike the status columns: adding a type later would mean
-- dropping and re-adding a constraint, which can't be written as `if not exists`. The union in
-- src/types/index.ts is the guard. `data` holds the text the notification needs (member names,
-- amounts, the session's title), fixed when it is made. The actor's account id is never sent to a
-- client; only their profile name is, read live.
create table if not exists notifications (
  id         text primary key,          -- server-minted "ntf_xxx"
  user_id    text not null references users (id) on delete cascade,  -- the recipient
  type       text not null,
  actor_id   text references users (id) on delete set null,
  session_id text references expense_sessions (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);

create index if not exists notifications_user_created_idx
  on notifications (user_id, created_at desc);

create index if not exists notifications_unread_idx
  on notifications (user_id) where read_at is null;

create index if not exists notifications_session_id_idx on notifications (session_id);
