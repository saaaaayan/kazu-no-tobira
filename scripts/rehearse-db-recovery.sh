#!/usr/bin/env bash
# Offline synthetic recovery rehearsal only. Never accepts a live database URL.
set -euo pipefail
umask 077
work="$(mktemp -d)"
src="kazu-dr-source-$$"
dst="kazu-dr-target-$$"
cleanup() {
  docker rm -f -v "$src" "$dst" >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
image=postgres:17
docker pull "$image" >/dev/null
docker image inspect --format='PostgreSQL rehearsal image {{index .RepoDigests 0}}' "$image"
for c in "$src" "$dst"; do
  docker run -d --network none --name "$c" -e POSTGRES_HOST_AUTH_METHOD=trust "$image" >/dev/null
  ready=0
  for attempt in {1..45}; do
    # TCP check avoids selecting the temporary initialization server.
    if docker exec "$c" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then ready=1; break; fi
    sleep 1
  done
  [[ "$ready" == 1 ]] || { echo 'Isolated PostgreSQL did not start'; exit 1; }
  docker exec "$c" psql -X -U postgres -v ON_ERROR_STOP=1 -q -c 'CREATE ROLE rehearsal_reader NOLOGIN NOSUPERUSER NOBYPASSRLS;'
  docker exec "$c" createdb -U postgres rehearsal
done
docker exec -i "$src" psql -X -U postgres -d rehearsal -v ON_ERROR_STOP=1 -q <<'SQL'
CREATE SCHEMA fixture_auth;
CREATE SCHEMA fixture_learning;
CREATE TABLE fixture_auth.accounts (id integer PRIMARY KEY);
CREATE TABLE fixture_learning.progress (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id integer NOT NULL REFERENCES fixture_auth.accounts(id),
  score integer NOT NULL CHECK (score BETWEEN 0 AND 10)
);
INSERT INTO fixture_auth.accounts VALUES (1),(2);
INSERT INTO fixture_learning.progress (account_id,score) VALUES (1,8),(2,10);
ALTER TABLE fixture_learning.progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_fixture ON fixture_learning.progress FOR SELECT TO rehearsal_reader USING (account_id = 1);
GRANT USAGE ON SCHEMA fixture_learning TO rehearsal_reader;
GRANT SELECT ON fixture_learning.progress TO rehearsal_reader;
SQL
# Generate an ephemeral test key. Nothing is uploaded or reused.
export GNUPGHOME="$work/gpg"
mkdir -m 700 "$GNUPGHOME"
head -c 32 /dev/urandom | base64 > "$work/key"
gpg_opts=(--batch --yes --no-symkey-cache --pinentry-mode loopback --passphrase-file "$work/key")
# Stream the consistent custom-format dump directly into authenticated GPG encryption.
docker exec "$src" pg_dump -U postgres -Fc rehearsal | gpg "${gpg_opts[@]}" --symmetric --cipher-algo AES256 --output "$work/dump.gpg"
(cd "$work"; sha256sum dump.gpg > dump.sha256; sha256sum -c dump.sha256)
# Both checksum and decryption must reject corrupted content.
python3 - "$work/dump.gpg" "$work/corrupt.gpg" <<'PY'
import pathlib, sys
data = bytearray(pathlib.Path(sys.argv[1]).read_bytes())
data[len(data)//2] ^= 0x80
pathlib.Path(sys.argv[2]).write_bytes(data)
PY
if [[ "$(sha256sum "$work/dump.gpg" | cut -d' ' -f1)" == "$(sha256sum "$work/corrupt.gpg" | cut -d' ' -f1)" ]]; then
  echo 'Checksum accepted corruption'; exit 1
fi
if gpg "${gpg_opts[@]}" --decrypt "$work/corrupt.gpg" >/dev/null 2>&1; then
  echo 'Decryption accepted corruption'; exit 1
fi
# Authenticate before any restore. Only synthetic plaintext is held in the private temp directory.
gpg "${gpg_opts[@]}" --output "$work/verified.dump" --decrypt "$work/dump.gpg"
docker exec -i "$dst" pg_restore -U postgres -d rehearsal --exit-on-error --single-transaction < "$work/verified.dump"
docker exec -i "$dst" psql -X -U postgres -d rehearsal -v ON_ERROR_STOP=1 -q <<'SQL'
DO $check$
DECLARE new_id integer;
BEGIN
  IF (SELECT count(*) FROM fixture_auth.accounts) <> 2 OR
     (SELECT count(*) FROM fixture_learning.progress) <> 2 OR
     (SELECT sum(score) FROM fixture_learning.progress) <> 18
  THEN RAISE EXCEPTION 'Restored data mismatch'; END IF;
  BEGIN
    INSERT INTO fixture_learning.progress (account_id,score) VALUES (999,1);
    RAISE EXCEPTION 'Foreign key was not restored';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO fixture_learning.progress (account_id,score) VALUES (1,11);
    RAISE EXCEPTION 'Check constraint was not restored';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  INSERT INTO fixture_learning.progress (account_id,score) VALUES (2,9) RETURNING id INTO new_id;
  IF new_id <= 2 THEN RAISE EXCEPTION 'Identity sequence was not restored'; END IF;
END
$check$;
SQL
rows="$(docker exec "$dst" psql -X -U postgres -d rehearsal -v ON_ERROR_STOP=1 -Atq -c 'SET ROLE rehearsal_reader; SELECT count(*) FROM fixture_learning.progress;')"
[[ "$rows" == 1 ]] || { echo 'Restored RLS/grants failed'; exit 1; }
echo 'PASS: synthetic encrypted dump, integrity rejection, restore, data, constraints, sequence, and RLS'
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  printf '%s\n' '### Synthetic database recovery rehearsal: PASS' 'Isolated synthetic data only; no live database, external backup, or full Supabase recovery verified.' >> "$GITHUB_STEP_SUMMARY"
fi
