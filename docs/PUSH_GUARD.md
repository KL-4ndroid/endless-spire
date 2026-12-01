# Development documentation push guard (P01-03a)

The project requires both DEVELOPMENT_LOG.md and DEVELOPMENT_PLAN.md in every substantive branch push, including documentation-only pushes. Node 22 and Git are sufficient; no npm packages required.

## Install per local clone
Check existing hooks before changing configuration:
```sh
git config --show-origin --get core.hooksPath
# Inspect any existing custom hooks and .git/hooks/pre-push. Integrate rather than overwrite.
git config --local core.hooksPath .githooks
```
The committed .githooks/pre-push is executable. On platforms that require it, ensure the executable bit is preserved. Do not overwrite an existing hook without review. To run the guard tests:
```sh
node --test scripts/check-push-docs.test.mjs
```
Manual range validation (full commit IDs, both objects fetched locally):
```sh
node scripts/check-push-docs.mjs --range <remote-old-sha> <local-new-sha>
```

## Policy
- Every existing branch update checks the net old-to-new committed tree, not uncommitted working files; non-fast-forward updates fail. Missing old objects fail closed; fetch the remote before retry.
- Existing UTF-8 log must remain an exact prefix; append a dated heading with increasing LOG ID and a substantive bullet (minimum length heuristic). Plan revision must increase, reference the latest log ID and change substantive body text, not only date/revision/whitespace.
- For a new branch, compare the tip against its first parent; its tip must contain fresh handoff changes. A root commit requires both documents. This conservative rule may reject publishing an existing unchanged commit or a new branch whose tip lacks documentation changes. No-op refs are ignored; deletion and tag pushes are rejected pending explicit owner review.
- All refs supplied to the hook must pass. This checks the net pushed range, not every individual commit. It detects format/presence/continuity, not whether statements are truthful.
- Local hook only works where installed and can be bypassed technically; no bypass without explicit owner approval. API ref updates do not invoke local hooks; verify against the actual previous remote head and candidate commit before updating, including log prefix/revision/body/ID and tested source blob hashes. GitHub Actions/required checks remain P01-03b, not enabled. No claim of server-side enforcement.
- Future CI must handle first-push/PR bases, branch protection, missing history and migration of older documents explicitly; do not silently rewrite historical logs.

## Evidence
LOG-0010: ten Node tests on real temporary Git repos, including local bare-remote push rejected without documents and accepted after both documents updated. Initial integration fixture failed because it tried to update the index mode for an untracked hook; corrected with chmod and isolated the bare remote; all ten passed on rerun. Existing 12 talent tests rerun pass; older 64 not rerun because full checkout unavailable.
