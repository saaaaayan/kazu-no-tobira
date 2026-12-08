#!/usr/bin/env bash
# Only synthetic bytes, fixed production bucket, no Supabase access. Manual approved probe only.
set -euo pipefail
umask 077
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == saaaaayan/kazu-no-tobira && "$GITHUB_REF" == refs/heads/main && "$GITHUB_EVENT_NAME" == workflow_dispatch ]] || exit 1
[[ -n "$AWS_ACCESS_KEY_ID" && -n "$AWS_SECRET_ACCESS_KEY" ]] || { echo 'Missing production R2 credentials'; exit 1; }
export AWS_DEFAULT_REGION=auto AWS_EC2_METADATA_DISABLED=true AWS_PAGER="" AWS_REQUEST_CHECKSUM_CALCULATION=WHEN_REQUIRED AWS_RESPONSE_CHECKSUM_VALIDATION=WHEN_REQUIRED AWS_MAX_ATTEMPTS=2
unset AWS_SESSION_TOKEN AWS_PROFILE AWS_ENDPOINT_URL AWS_ENDPOINT_URL_S3
endpoint=https://0d4d021296f42f2365405c4713f5de5c.r2.cloudflarestorage.com
bucket=kazu-no-tobira-db-production
w="$(mktemp -d)"
trap 'rm -rf -- "$w"' EXIT
export GNUPGHOME="$w/gpg"
mkdir -m 700 "$GNUPGHOME"
head -c 32 /dev/urandom | base64 > "$w/key"
printf 'Synthetic R2 connection fixture. No user data.\n' > "$w/fixture"
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$w/key" --symmetric --cipher-algo AES256 --output "$w/fixture.gpg" "$w/fixture"
key="rehearsals/connection/$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$(cat /proc/sys/kernel/random/uuid).gpg"
s3(){ aws --endpoint-url "$endpoint" --cli-connect-timeout 10 --cli-read-timeout 20 s3api "$@"; }
# Never write to test. Only request its bucket metadata to check denial.
if s3 head-bucket --bucket kazu-no-tobira-db-test >"$w/denial" 2>&1; then
  echo 'ERROR: production key can access test bucket'; exit 1
fi
grep -Eq '403|Forbidden|AccessDenied' "$w/denial" || { echo 'Could not establish test access denial'; exit 1; }
echo 'PASS: test bucket access denied'
s3 put-object --bucket "$bucket" --key "$key" --body "$w/fixture.gpg" --content-type application/octet-stream --if-none-match '*' >/dev/null
s3 get-object --bucket "$bucket" --key "$key" "$w/download.gpg" >/dev/null
[[ "$(sha256sum "$w/fixture.gpg" | cut -d' ' -f1)" == "$(sha256sum "$w/download.gpg" | cut -d' ' -f1)" ]]
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$w/key" --decrypt --output "$w/recovered" "$w/download.gpg"
cmp "$w/fixture" "$w/recovered"
echo 'PASS: encrypted synthetic upload, download, SHA-256 and decryption'
# Attempt deletion of ONLY the unique synthetic fixture; never any other object.
if s3 delete-object --bucket "$bucket" --key "$key" >"$w/lock" 2>&1; then
  echo 'ERROR: synthetic object could be deleted despite expected lock'; exit 1
fi
grep -Eq 'ObjectLockedByBucketPolicy' "$w/lock" || { echo 'Could not establish bucket-lock denial'; exit 1; }
s3 head-object --bucket "$bucket" --key "$key" >/dev/null
echo 'PASS: production bucket lock rejected deletion; synthetic object remains'
printf '%s\n' '### R2 production synthetic connection: PASS' 'Test bucket access denied. Encrypted synthetic upload/download, hash, decryption and delete protection verified. No real DB backup performed. The small synthetic object remains locked.' >> "$GITHUB_STEP_SUMMARY"
