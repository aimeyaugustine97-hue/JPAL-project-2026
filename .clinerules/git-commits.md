# Git commits — granularity, message format, no push

## Prime directive

Commit finished, self-contained work as it is completed. Never push. A push or pull request happens only when the user explicitly requests it in the same request using words such as "push", "publish", or "open a PR".

## 1. Never push or rewrite history

- Never run `git push`, `git push -u`, `git push --force`, `gh pr create`, or `gh pr merge`.
- Never amend a commit that already exists on a remote branch.
- Never run `git reset --hard`, `git checkout -- .`, `git clean -fd`, or `git stash drop` against uncommitted user work.
- Never change Git configuration, hooks, remotes, branch settings, or branch protections.
- Ask before committing on a detached `HEAD` or unexpected branch, creating or switching branches, resolving merge conflicts, or splitting or merging commits after the fact.
- End tasks that create commits with the work committed locally but not pushed, and report the commit hashes.

## 2. Commit granularity — one commit per intent

- Create a commit as soon as one self-contained change is complete: a fix, feature step, refactor, test addition, or documentation update. Commit it before starting unrelated work.
- Never bundle unrelated changes. Three separate concerns require three separate commits.
- If the user asks for one commit, keep unrelated files out and report what was intentionally left uncommitted.
- Stage by explicit path only: `git add <file> <file>`. Never use `git add .`, `git add -A`, `git add -u`, or `git commit -a`.
- Before every commit, run `git status` and inspect `git diff --staged`. Confirm that only intended files and hunks are staged, and unstage anything else.
- Never create an empty commit. If no intended changes are staged, report that no commit was created.
- Do not commit files not needed for the requested work, including unrelated reformatting, lockfile churn, generated artifacts, or vendored code. Restore unrelated changes or ask first.
- Never commit secrets or noise, including `.env*`, credentials, keys, `node_modules/`, `dist/`, `build/`, `coverage/`, `*.log`, `.DS_Store`, or editor temporary files. Exclude them and warn the user if they appear in `git status`.

## 3. Mandatory commit-message format

```text
[Component][Subcomponent] Short imperative description

One or two sentences maximum.
```

### Subject line

- Use exactly two PascalCase bracketed tags followed by one space: `[Component][Subcomponent] Description`.
- Use a short imperative description such as `Add`, `Fix`, `Remove`, `Rename`, `Refactor`, or `Speed up`; never use past tense.
- Do not use a trailing period, emoji, Conventional Commit prefixes, AI or tool references, or ticket IDs unless the repository already consistently uses ticket IDs.
- Keep the subject at or below 72 characters; target 60 or fewer.
- Derive component and subcomponent from real repository structure, such as folders, packages, or modules. Reuse tags already established in `git log` when possible.
- Both tags are always required. For a cross-cutting change, use the lowest meaningful denominator, such as `[Core][Repo]` or `[Repo][Config]`, rather than vague tags such as `[Misc][General]`.

### Body

- Leave one blank line after the subject.
- Write one or two sentences only, with at most 200 characters total.
- State what changed and why it matters; omit implementation detail.
- Do not use bullet lists, headings, signatures, trailers, `Co-authored-by`, or phrases such as "As requested."

## 4. Validate before committing

- Inspect the repository's available checks before committing, including scripts and configuration in files such as `package.json`, `pyproject.toml`, `Makefile`, and CI configuration.
- Run relevant checks for the changed area whenever available.
- Never bypass Git hooks with `--no-verify`, `-n`, `HUSKY=0`, or equivalent workarounds.
- If a hook or check fails, fix the cause before committing.
- If a relevant check cannot run, a commit may still be created when otherwise safe, but the final response must list what was not run and why.

## 5. Reporting after commits

After creating one or more commits:

1. Run `git log --oneline -n <number-of-created-commits>`.
2. Report each created commit hash and subject.
3. End with exactly: `Not pushed — tell me when to push.`

## 6. Ask instead of guessing

Pause and ask before committing on a detached `HEAD` or unexpected branch, creating or switching branches, resolving merge conflicts, or splitting or merging commits after the fact.