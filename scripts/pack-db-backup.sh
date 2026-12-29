#!/usr/bin/env bash
# Package ONLY explicitly allowed dump files. No database access, network, upload, or deletion of source.
set -euo pipefail
umask 077
[[ $# == 4 ]] || { echo 'Usage: pack-db-backup.sh dump-dir recipient-public-key expected-fingerprint output-dir' >&2; exit 2; }
src="$(realpath "$1")"
key="$(realpath "$2")"
fingerprint="$3"
out="$(realpath "$4")"
[[ "$fingerprint" =~ ^[A-F0-9]{40}$ ]] || { echo 'Invalid recipient fingerprint' >&2; exit 1; }
[[ -d "$src" && -d "$out" && "$src" != "$out" && -f "$key" ]] || exit 1
[[ ! -e "$out/backup.tar.gpg" && ! -e "$out/backup.sha256" ]] || { echo 'Refusing overwrite' >&2; exit 1; }
files=(roles.sql schema.sql data.sql)
for f in "${files[@]}"; do
  [[ -f "$src/$f" && ! -L "$src/$f" && -s "$src/$f" ]] || { echo 'Required dump file missing or invalid' >&2; exit 1; }
done
for f in history_schema.sql history_data.sql managed_schema_changes.sql; do
  if [[ -e "$src/$f" || -L "$src/$f" ]]; then
    [[ -f "$src/$f" && ! -L "$src/$f" && -s "$src/$f" ]] || exit 1
    files+=("$f")
  fi
done
[[ -e "$src/history_schema.sql" && -e "$src/history_data.sql" || ! -e "$src/history_schema.sql" && ! -e "$src/history_data.sql" ]] || { echo 'Incomplete migration history' >&2; exit 1; }
work="$(mktemp -d "$out/.pack.XXXXXXXX")"
cleanup(){ rm -rf -- "$work"; }
trap cleanup EXIT
trap 'exit 130' INT TERM
export GNUPGHOME="$work/gnupg"
mkdir -m 700 "$GNUPGHOME"
gpg --batch --quiet --import "$key" 2>"$work/import.log"
actual="$(gpg --batch --with-colons --list-keys | awk -F: '$1=="pub"{p=1;next} p&&$1=="fpr"{print $10;p=0}')"
[[ "$actual" == "$fingerprint" ]] || { echo 'Recipient key fingerprint mismatch' >&2; exit 1; }
[[ -z "$(gpg --batch --with-colons --list-secret-keys | grep '^sec:' || true)" ]] || { echo 'Secret key not permitted' >&2; exit 1; }
tar --format=posix -C "$src" -cf - -- "${files[@]}" | gpg --batch --quiet --trust-model always --recipient "$fingerprint" --cipher-algo AES256 --encrypt --output "$work/backup.tar.gpg" 2>"$work/encrypt.log"
[[ -s "$work/backup.tar.gpg" ]] || exit 1
(cd "$work"; sha256sum backup.tar.gpg > backup.sha256; sha256sum -c backup.sha256)
# Hard links refuse an existing destination; work is on the same filesystem.
ln "$work/backup.tar.gpg" "$out/backup.tar.gpg"
ln "$work/backup.sha256" "$out/backup.sha256"
echo 'Encrypted package created; independent storage and restore not verified.'
