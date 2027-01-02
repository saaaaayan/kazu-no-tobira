// C76: the question drafts (with answers) live in a private repository, not in this public one.
// Which folder is read, in this order:
//   1. KAZU_QUESTION_DRAFTS (a folder shaped like content/drafts, e.g. questions/drafts of a QA checkout)
//   2. content/drafts, while this commit still carries it (before the switch, and older releases)
//   3. the commit named in content/question-source.json, fetched with this PC's GitHub sign-in
// GitHub's builds need none of them: the web build reads no drafts, and tests that need them are skipped.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

// Without using the network. undefined when the drafts are not on this PC.
export function localDrafts() {
  const given = process.env.KAZU_QUESTION_DRAFTS;
  if (given) {
    if (!existsSync(resolve(given, 'toc.e1.n01.json'))) throw new Error('KAZU_QUESTION_DRAFTS has no drafts: ' + given);
    return resolve(given);
  }
  const kept = join(root, 'content/drafts');
  return existsSync(kept) ? kept : undefined;
}

// Fetched once per run: the import asks for this folder once for every drawn figure.
let fetched;

// The drafts without using the network: on this PC, or already fetched by this run.
export const availableDrafts = () => localDrafts() ?? fetched;

export function draftsDir() {
  const local = localDrafts();
  if (local) return local;
  if (fetched) return fetched;
  const { repository, commit, path } = JSON.parse(readFileSync(join(root, 'content/question-source.json'), 'utf8'));
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository) || !/^[0-9a-f]{40}$/.test(commit) || !/^[\w/-]+$/.test(path)) {
    throw new Error('content/question-source.json is broken.');
  }
  const checkOut = checkout => {
    mkdirSync(checkout, { recursive: true });
    const git = (...args) => execFileSync('git', ['-C', checkout, ...args],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
    if (!existsSync(join(checkout, '.git'))) git('init', '--quiet');
    git('fetch', '--quiet', '--depth', '1', 'https://github.com/' + repository + '.git', commit);
    // Every run checks the files out again, so a changed or half-written copy is not read.
    git('-c', 'core.autocrlf=false', 'checkout', '--quiet', '--force', 'FETCH_HEAD');
    git('clean', '--quiet', '-fdx');
    return (fetched = join(checkout, path));
  };
  const kept = join(tmpdir(), 'kazu-question-drafts', commit);
  try {
    return checkOut(kept);
  } catch {
    // A run that was stopped half-way, or another one running now, leaves git lock files in the kept
    // folder (which Windows may not let us delete): fetch into a folder of this run's own instead.
    return checkOut(mkdtempSync(kept + '-'));
  }
}
