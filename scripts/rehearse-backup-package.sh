#!/usr/bin/env bash
set -euo pipefail
umask 077
w="$(mktemp -d)"
trap 'rm -rf -- "$w"' EXIT
mkdir -m 700 "$w/keyring" "$w/input" "$w/out" "$w/recovered"
export GNUPGHOME="$w/keyring"
gpg --batch --pinentry-mode loopback --passphrase '' --quick-generate-key 'Synthetic Backup Fixture' rsa2048 encr 1d >/dev/null 2>&1
fp="$(gpg --batch --with-colons --list-keys | awk -F: '$1=="fpr"{print $10;exit}')"
gpg --batch --export "$fp" > "$w/public.gpg"
for f in roles schema data; do printf '%s\n' "Synthetic fixture $f" > "$w/input/$f.sql"; done
bash scripts/pack-db-backup.sh "$w/input" "$w/public.gpg" "$fp" "$w/out"
(cd "$w/out"; sha256sum -c backup.sha256)
gpg --batch --decrypt "$w/out/backup.tar.gpg" > "$w/recovered.tar" 2>/dev/null
tar -xf "$w/recovered.tar" -C "$w/recovered"
diff -r "$w/input" "$w/recovered"
mkdir "$w/rejected"
if bash scripts/pack-db-backup.sh "$w/input" "$w/public.gpg" 0000000000000000000000000000000000000000 "$w/rejected"; then exit 1; fi
rm "$w/input/data.sql"
if bash scripts/pack-db-backup.sh "$w/input" "$w/public.gpg" "$fp" "$w/rejected"; then exit 1; fi
[[ -z "$(ls -A "$w/rejected")" ]]
echo 'PASS: public-key-only packaging, authenticated decryption, fingerprint and missing-input rejection'
