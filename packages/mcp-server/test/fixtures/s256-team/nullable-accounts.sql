CREATE TYPE account_status AS ENUM ('pending', 'active', 'closed');
CREATE TABLE accounts (
 id integer PRIMARY KEY,
 name text,
 email varchar(320),
 website text,
 notes text,
 status account_status,
 tier text CHECK (tier IN ('free', 'pro')),
 seats integer CHECK (seats >= 1 AND seats <= 500),
 balance numeric(12,2),
 active boolean,
 opened_on date,
 owner_id uuid,
 tags text[],
 settings jsonb,
 created_at timestamptz DEFAULT now(),
 updated_at timestamptz
);

CREATE TABLE users (id integer PRIMARY KEY, email text NOT NULL, display_name text);
