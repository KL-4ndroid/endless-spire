import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const LOG = 'DEVELOPMENT_LOG.md';
const PLAN = 'DEVELOPMENT_PLAN.md';
const oid = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const zero = value => /^0+$/.test(value);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
function assert(ok, message) { if (!ok) throw new Error(message); }
function commit(sha) { assert(oid.test(sha) && !zero(sha), 'Invalid commit ID'); assert(git('cat-file', '-t', sha).trim() === 'commit', 'Expected commit object'); }
function readDoc(sha, path) {
  const entry = git('ls-tree', sha, '--', path);
  assert(/^100(?:644|755) blob [0-9a-f]+\t/.test(entry), `${path} must be a regular tracked file at ${sha}`);
  return git('show', `${sha}:${path}`);
}
function headings(text) {
  const entries = [...text.matchAll(/^## \d{4}-\d{2}-\d{2}｜[^\n]+? \/ LOG-(\d{4,})｜[^\n]+$/gm)];
  const ids = entries.map(m => Number(m[1]));
  assert(ids.length > 0 && ids.every((n,i) => Number.isSafeInteger(n) && n > (ids[i-1] ?? 0)), 'Log IDs must be strictly increasing');
  return entries;
}
function revision(text) {
  const match = text.match(/^計畫修訂：([0-9]+)（LOG-(\d{4,})）[ \t]*$/m);
  assert(match && Number.isSafeInteger(Number(match[1])) && Number(match[1]) > 0 && Number.isSafeInteger(Number(match[2])), 'Plan revision header missing or invalid');
  return { rev: Number(match[1]), log: Number(match[2]) };
}
const body = text => text.replace(/^更新日期：[^\n]*\n/m, '').replace(/^計畫修訂：[^\n]*\n/m, '').replace(/\s/g, '');

/** Validate the net outgoing range, using immutable Git objects rather than the working tree. */
export function checkRange(base, head) {
  commit(head);
  if (base === head) return;
  if (base !== null) { commit(base); git('merge-base', '--is-ancestor', base, head); }
  const nextLog = readDoc(head, LOG), nextPlan = readDoc(head, PLAN);
  const entries = headings(nextLog), current = revision(nextPlan);
  assert(current.log === Number(entries.at(-1)[1]), 'Plan must reference latest log ID');
  const oldLog = base === null ? '' : readDoc(base, LOG);
  const oldPlan = base === null ? '' : readDoc(base, PLAN);
  assert(nextLog.startsWith(oldLog), 'Log history must be preserved byte-for-byte');
  const appended = entries.filter(m => m.index >= oldLog.length);
  assert(appended.length > 0, 'Append a new dated LOG entry');
  for (const [i,m] of appended.entries()) {
    const detail = nextLog.slice(m.index + m[0].length, appended[i+1]?.index ?? nextLog.length);
    assert(/^\s*-\s+\S.{9,}$/m.test(detail), 'Each new log entry needs a substantive bullet');
  }
  if (base !== null) {
    assert(current.rev > revision(oldPlan).rev, 'Increment plan revision');
    assert(body(nextPlan) !== body(oldPlan), 'Update plan content, not only date/revision/whitespace');
  } else assert(body(nextPlan).length > 20, 'Initial plan is empty');
}

/** Git supplies four fields per outgoing ref. New branches must document their tip commit. */
export function checkPush(input) {
  for (const line of input.split(/\r?\n/).filter(Boolean)) {
    const fields = line.trim().split(/\s+/);
    assert(fields.length === 4, 'Malformed pre-push input');
    const [,local,remoteRef,remote] = fields;
    assert(oid.test(local) && oid.test(remote), 'Invalid pre-push object ID');
    assert(remoteRef.startsWith('refs/heads/') && !zero(local), 'Branch deletion or non-branch push requires explicit owner review');
    if (local === remote) continue;
    commit(local);
    // Ref creation: compare against first parent; a root commit has no baseline.
    const base = zero(remote) ? (git('rev-list', '--parents', '-n', '1', local).trim().split(/\s+/)[1] ?? null) : remote;
    checkRange(base, local);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [mode, base, head] = process.argv.slice(2);
    if (mode === '--pre-push' && base === undefined) checkPush(readFileSync(0, 'utf8'));
    else if (mode === '--range' && base && head) checkRange(base, head);
    else throw new Error('Usage: check-push-docs.mjs --pre-push | --range <base-sha> <head-sha>');
    console.log('Development documentation check passed');
  } catch (err) { console.error(`Push documentation check failed: ${err.message}`); process.exitCode = 1; }
}
