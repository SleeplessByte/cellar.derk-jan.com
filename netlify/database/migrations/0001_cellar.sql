CREATE TABLE wines (
  id integer PRIMARY KEY,
  position integer NOT NULL,
  record jsonb NOT NULL
);

CREATE TABLE files (
  name text PRIMARY KEY,
  body bytea NOT NULL
);

CREATE TABLE owner_tokens (
  hash text PRIMARY KEY,
  purpose text NOT NULL CHECK (purpose IN ('login', 'session')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

-- The token is not hashed, because the owner can show the QR code again.
CREATE TABLE shares (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  token text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE guests (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  share_id integer NOT NULL REFERENCES shares (id),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  token_hash text NOT NULL UNIQUE
);

-- A change or a rating without a guest is from the owner.
CREATE TABLE bottle_changes (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  wine_id integer NOT NULL REFERENCES wines (id),
  guest_id integer REFERENCES guests (id),
  change smallint NOT NULL CHECK (change IN (-1, 1)),
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX bottle_changes_wine ON bottle_changes (wine_id);

CREATE TABLE ratings (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  wine_id integer NOT NULL REFERENCES wines (id),
  guest_id integer REFERENCES guests (id),
  stars smallint CHECK (stars BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '' CHECK (char_length(comment) <= 1000),
  rated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (stars IS NOT NULL OR comment <> ''),
  UNIQUE NULLS NOT DISTINCT (wine_id, guest_id)
);
