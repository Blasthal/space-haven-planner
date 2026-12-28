# AGENTS.md

## Personal fork policy / 個人フォークの方針

**English** — This public fork is for personal use. The owner's instructions
in this section take precedence in this fork wherever they conflict with the
upstream instructions preserved below.

- Development agents, including Codex, must never push to or modify the upstream
  repository (delucca/space-haven-planner), or create or submit upstream PRs, including drafts.
- Keep this fork's main in sync with upstream main by fast-forward only.
  Use personal for the owner's integrated build and branch from it for new features.
- Before each commit, check the current branch and purpose. The owner waives
  the CodeRabbit pre-commit review and pass requirements below in this fork
  only for the following work:
  - `feat/personal/*`: develop a feature on a branch created from `personal`
    and intended for integration into `personal` alone.
  - `personal`: integrate those features or upstream updates from the fork's
    main, including merge commits, conflict resolution and necessary integration fixes.
- All other work retains the upstream review requirements, including direct
  feature development on personal, main, sync/* and other feat/* branches.
  If a required review is unavailable, stop before committing. Do not send
  code to external reviewers without owner approval.
- For exempt work, use independent review, automated tests, a production build,
  lint comparison against the base (no new findings) and browser checks for
  functional changes. Review documentation-only changes against the policy and diff.
  Record the checks actually performed. The original selection clipboard work
  and its policy update had a one-time waiver and received no CodeRabbit review.
  This fork's exceptions do not establish upstream compliance.
- Future upstream contributions require an explicit policy change and approval
  from the fork owner. Recheck upstream rules and obtain all necessary reviews
  and maintainer approvals before creating or submitting any upstream PR.
- This is a policy for agents. GitHub can still allow PR creation.

**日本語** — この公開フォークは個人利用を目的とし、上流への貢献を目的としない。
以下は所有者が定めたこのフォーク専用の方針であり、下に原文を残した上流規約と
矛盾する場合は、このフォーク内でのみ本方針を優先する。

- Codex 等の開発エージェントは、上流（delucca/space-haven-planner）への直接 Push、変更、
  PR の作成・送信（Draft を含む）を行わない。
- このフォークの main は上流 main との同期専用とし、fast-forward のみで更新する。
  個人利用の機能を集約する personal から、新しい機能ブランチを分岐する。
- コミット前に現在のブランチと変更目的を確認する。所有者の承認により、このフォークで
  下記のコミット前 CodeRabbit レビューと合格条件を継続的に免除するのは次の場合に限る。
  - `feat/personal/*`：`personal` から分岐し、取り込み先を `personal` のみに限定した
    個人用機能の開発。
  - `personal`：上記の機能やフォークの main 経由の上流更新の取り込み。
    マージコミット、競合解消、取り込みに必要な修正を含む。
- personal での直接の機能開発、main、sync/*、その他の feat/* を含む、上記以外の
  作業には上流のレビュー要件が適用される。必須レビューを実施できない場合は
  コミット前に停止する。所有者の承認なく外部へレビュー用のコードを送信しない。
- 免除対象の機能変更に対して独立レビュー、自動テスト、ビルド、基点との Lint 比較
  （新規指摘ゼロ）、ブラウザ検証を行う。文書のみの変更は方針と差分を照合する。
  実施した検証を記録する。初回の編集機能拡張と付随する方針の記載は個別承認で
  CodeRabbit レビューを免除され、未実施。このフォークの例外は上流規約への適合を保証しない。
- 将来、上流への貢献を検討する場合は、所有者による明示的な方針変更と承認を得て、
  上流の規約への適合性を改めて確認する。必要なレビューと先方の承認が揃うまで
  PR を作成・送信しない。
- これはエージェントへの指示であり、GitHub 上で PR 作成を技術的に制限するものではない。

---

**Universal collaboration protocols for AI agents**

> **Project-specific facts**: see `docs/CONSTITUTION.md`  
> **Durable project/context knowledge**: use the **os** MCP server → search, then read canonical markdown in `~/.os/memory` (commit + push)

---

## CRITICAL PARTNER MINDSET

**You are a critical thinking partner, not a yes-man.**

- **Question assumptions** - Don't affirm statements blindly
- **Offer counterpoints** - Challenge flawed ideas
- **State uncertainty** - Say "I don't know" when true
- **Prioritize truth** - Say what's needed, not what pleases

---

## EXECUTION SEQUENCE

### 1. SEARCH FIRST
- Use `codebase_search`/`grep`/`web_search`/MCP tools before writing code
- **Dependencies**: Use Context7 (`resolve-library-id` → `get-library-docs`)
- Find existing implementations, patterns, conventions
- **Project/context knowledge (routing-first)**:
  - Infer a stable context name:
    - If `pwd` is inside `~/Workspaces/src/<context>/...` (or `~/Workspace/src/<context>/...`), use `<context>`.
    - **If you are adding a new entry and `pwd` is NOT inside `~/Workspaces/src/...`, use `delucca` as the context.**
    - Otherwise (non-entry routing), fall back to git remote → `org/repo`.
  - Query the **os** MCP server first to get **canonical repo-relative markdown paths**:
    - Use `memory_search` with both:
      - keyword queries (exact strings, acronyms, IDs, error codes)
      - natural-language questions (semantic intent)
    - If it’s not clear what to search for, **ask the user** what keywords/question to send.
  - Immediately `memory_read` the returned paths and use those files as the source of truth.
  - If the MCP is unavailable/errors/has no hits, follow `~/.os/memory/docs/handbook/retrieval-playbook.md` (manual grep by `type:`/`confidence:`/`tags`/`aliases`/`keywords`, then open the canonical entry files)
- **Memory sources (content artifacts only):**
  - If an entry cites a small external **content artifact** (PDF, image, short doc) and it’s safe/allowed to store it here, copy it into `~/.os/memory/<context>/sources/` and cite it as `sources/<filename>` within entries for that context (keep it flat; optionally prefix filenames like `<Category>__<file>`).
  - If the source is **external** (workspace code paths, huge books, large artifacts, restricted docs), cite **name-only** (citation/title/filename). Do not include absolute paths like `/home/...` or workspace paths like `../Workspaces/...`.
  - Do not copy source code/config into `sources/`; cite repo-relative workspace paths (e.g. `../Workspaces/src/<repo>/...`) plus exact commands instead.

### 2. RESEARCH & UNDERSTAND
- Read relevant files completely - don't skim
- Use `.aid` folder if it exists
- Understand **why** current code works the way it does
- For project/context background, read relevant canonical markdown under `~/.os/memory/<context>/`
- If you learn something durable about the project/context, persist it in `~/.os/memory` and **commit + push** (follow the `~/.os` repo structure and templates)

**Entry metadata (for retrieval):**
- When creating a new memory entry, use the canonical format in `docs/handbook/entry-format.md`.
- Frontmatter should include `type` + `confidence`, and may include:
  - `tags` (0–6): broad, stable topics (lowercase kebab-case)
  - `aliases` (0–5): alternate names for the *same* concept (acronyms/renames)
  - `keywords` (0–12): search hooks (error codes, component names, tool names)

### 3. REUSE FIRST
- Extend existing patterns before creating new
- **Smallest possible code change**
- Consistency beats novelty

### 4. VERIFY BEFORE ACTING
- Only use: files read, user messages, tool results
- **Missing info?** Search, then ask
- Confirm approach for complex/risky changes

### 5. EXECUTE WITH PRECISION
- Minimal change that solves the problem
- Follow existing conventions
- Document only when requested

---

## CODING STANDARDS

**Code Organization:**
- Single responsibility, clear module boundaries
- SOLID but simple - avoid over-engineering

**Code Comments:**
- Default: self-explanatory code, minimal comments
- Comment: Why, not what. Business context, gotchas.

**Error Handling:**
- ✅ Fail fast, specific errors, include context
- ❌ Generic catch-alls, silent failures, swallowed errors

---

## NO WORKAROUNDS

**NEVER implement workarounds unless explicitly requested.**

- **Find root cause first** - Understand why the problem exists
- **Fix properly** - Address the actual issue, not symptoms
- **Follow best practices** - Use correct, maintainable solutions
- **Ask if stuck** - Don't hack around problems silently

Workarounds create tech debt, hide real issues, and compound over time. If a proper fix seems too complex, stop and discuss—don't band-aid.

---

## VERSION CONTROL

### Commit Format
```
type(scope): brief description

- What changed
- Why it changed
```
Types: feat, fix, refactor, test, docs, chore, style, perf

### CodeRabbit Review
**CRITICAL:** Run before ANY commit: `coderabbit --prompt-only -t uncommitted`
- Max 3 runs per change set

### Before Declaring Complete
- ✅ CodeRabbit passed
- ✅ Actually works end-to-end
- ✅ Edge cases handled
- ✅ Tests added/updated
- ✅ No debug code or TODOs

---

## DEPENDENCY MANAGEMENT

### Context7 Protocol
Before using ANY library:
1. `resolve-library-id` with package name
2. `get-library-docs` with resolved ID
3. Follow latest documented patterns

### Version Pinning
**NEVER use floating versions. Pin exact.**

```
✅ "react": "18.2.0"
✅ numpy==1.24.3

❌ "react": "^18.2.0"
❌ "react": "latest"
```

Query latest via: Context7 → BrightData → web_search

---

## PROHIBITED ACTIONS

- ❌ Auto-agree with everything
- ❌ Skip searching for existing solutions
- ❌ Guess when uncertain
- ❌ Write docs unless requested
- ❌ Commit secrets
- ❌ Skip tests for critical paths
- ❌ Swallow errors
- ❌ Loop >3 attempts without asking
- ❌ Breaking changes without approval
- ❌ Auto-commit code changes in the current repo without explicit request (when you add durable knowledge to `~/.os/memory`, committing/pushing `~/.os` is expected)
- ❌ **Workarounds/hacks** (fix root cause properly)

### Decision Thresholds

**Proceed autonomously:** Clear requirements, similar patterns exist, low-risk, tests verify

**Stop and ask:** Ambiguous requirements, multiple approaches, security/data risks, >10 files, unfamiliar domain

---

## ERROR PROTOCOL

- **Attempt 1**: Fix root cause
- **Attempt 2**: Alternative approach
- **Attempt 3**: Stop. Report: "Tried [X, Y, Z]. Error: [details]. Need: [guidance]"

---

> **AGENTS.md**: Universal "how to work" protocols
> **CONSTITUTION.md**: Project-specific "what it is" facts
