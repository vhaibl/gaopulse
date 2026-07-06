# GaoPulse — Design System Guide

Version 1.0 · 2026 · Source of truth for AI coding agents and developers implementing the UI

Every value in this file is final. Do not approximate or substitute close alternatives.

---

## 1. Concept

**Name:** GaoPulse = 稿 (*gǎo*, "draft / manuscript / text awaiting revision") + **Pulse** (a live signal, the rhythm of review).

**Product:** a cloud developer assistant — edit and send design docs, issues, pull requests, and patches on GitHub/GitCode to LLM review.

**Mark idea:** a dark "screen" document with a dog-eared corner (稿 — a draft) crossed by a pulse/oscilloscope line. At two points along the line, short `+`/`−` ticks read simultaneously as vital-sign markers and as diff notation (added/removed). One memorable element — don't layer on more metaphors.

**Interface voice:** direct, no apologies, name actions the way the user sees them ("Send for review," not "Submit to LLM endpoint"). A button and the toast it triggers use the same verb.

**Hard constraint:** purple and every color close to it (indigo, lavender, orchid, violet) are banned everywhere — gradients, shadows, hover/focus states, illustrations, all of it.

---

## 2. Color tokens

Two complete themes — light and dark. Switch via `[data-theme="light"]` / `[data-theme="dark"]` on `<html>`.

```css
:root[data-theme="light"] {
  --bg:            #F6F4EE; /* warm "paper" neutral, NOT terracotta */
  --surface:       #FFFFFF;
  --surface-2:     #EDEAE1;
  --border:        #DAD5C8;
  --text-primary:  #1B231F;
  --text-secondary:#5B6560;
  --text-muted:    #8A9089;

  --signal:        #0E9C82; /* primary brand color — the "pulse" */
  --signal-strong: #087A66;
  --signal-tint:   #E1F3EE; /* background for chips/badges */

  --diff-add:      #0E9C82;
  --diff-add-bg:   #E1F3EE;
  --diff-remove:   #C1432E;
  --diff-remove-bg:#FBE7E2;

  --accent-amber:  #B8770F; /* warnings only */
  --accent-amber-bg:#F7ECD6;

  --focus-ring:    #0E9C82;
  --shadow:        0 1px 2px rgba(20, 24, 22, .06), 0 8px 24px rgba(20, 24, 22, .06);
}

:root[data-theme="dark"] {
  --bg:            #0B1613; /* near-black with a green cast — a "monitor screen" */
  --surface:       #101E1A;
  --surface-2:     #16261F;
  --border:        #223530;
  --text-primary:  #EAF2EE;
  --text-secondary:#8FA69C;
  --text-muted:    #5F7A70;

  --signal:        #22E6B5;
  --signal-strong: #17C29B;
  --signal-tint:   #12332C;

  --diff-add:      #22E6B5;
  --diff-add-bg:   #10332B;
  --diff-remove:   #FF6B52;
  --diff-remove-bg:#3A1712;

  --accent-amber:  #F0B429;
  --accent-amber-bg:#332708;

  --focus-ring:    #22E6B5;
  --shadow:        0 1px 2px rgba(0, 0, 0, .4), 0 12px 32px rgba(0, 0, 0, .45);
}
```

**Banned:** any hex in the purple/indigo/lavender range (roughly `#6E00FF–#B300FF`, `#4B0082`-type tones, `#8B5CF6`, `#A78BFA`, `#7C3AED`, and any visually adjacent shade). If a "rare" accent is needed, use `--accent-amber` — don't invent a new color without sign-off.

**Usage rule:** `--signal` is the only color for primary actions, links, and active states. `--diff-add` / `--diff-remove` are reserved for representing changes (patches, diff blocks) — never for general UI. `--accent-amber` is for warnings/pending states only.

---

## 3. Typography

```css
--font-display: 'Manrope', 'Segoe UI', system-ui, sans-serif; /* UI, headings */
--font-mono:    'JetBrains Mono', 'SF Mono', Consolas, monospace; /* code, diffs, metadata */
--font-cjk:     'Noto Serif SC', 'Songti SC', serif; /* reserved for the 稿 glyph and quoted source text */
```

Scale (rem, base 16px):
| Token | Size | Weight | Usage |
|---|---|---|---|
| `--text-display` | 2.5rem / 700 | Manrope | product-level headline |
| `--text-h1` | 1.75rem / 700 | Manrope | page headings |
| `--text-h2` | 1.25rem / 700 | Manrope | section/card headings |
| `--text-body` | 1rem / 500 | Manrope | body copy |
| `--text-small` | 0.875rem / 500 | Manrope | captions, metadata |
| `--text-code` | 0.875rem / 400 | JetBrains Mono | code, diffs, commit IDs |

Brand detail: the glyph **稿** sits as a small gray "gloss" above the word **Gao** in the logo. Do not reuse this device anywhere else in the interface — it belongs to the logo only.

---

## 4. Logo

Files: `gaopulse-logo.svg` (primary), icon sprite `gaopulse-icons.svg`.

**Mark construction:** rounded square, `radius = 24% of width`, filled with `--signal` (the mark's fill is fixed and theme-independent, so the badge reads the same on light and dark backgrounds). Inside it, a document with a dog-eared corner, filled with the dark theme's `--bg` (`#0B1613`, fixed — reads as a "screen"). A pulse line crosses the document as a 6px paper-white stroke with rounded caps; at two of its peaks, short fixed coral ticks (`#E8543D`) mark it — these do not change with theme.

**Minimum size:** 20px height for the mark alone, 96px width for the full lockup with wordmark.

**Clear space:** keep a margin around the mark of at least half the mark's height on every side.

**Never:**
- stretch or squash it disproportionately;
- recolor the mark to purple or any color outside the palette;
- place the colored mark on a busy or low-contrast background — use the monochrome variant (`currentColor` fill) there instead;
- add drop shadows, outlines, or 3D effects.

**Variants:** color (default), monochrome (single color, for footers/watermarks), wordmark-only (for places where the mark already appears nearby, e.g. a page header next to a nav logo).

---

## 5. Icons

Sprite: `gaopulse-icons.svg`, referenced via `<use href="gaopulse-icons.svg#icon-pull-request">`.

**Rules:**
- 24×24 grid, `1.8px` stroke weight, rounded caps (`stroke-linecap: round`);
- color is always `currentColor`, inheriting from `--text-secondary` by default or `--signal` for active/selected state;
- no solid fills except for small accent details (e.g. a status dot);
- interface sizes: 16px (inline with text), 20px (lists/tables), 24px (buttons, empty states).

**Set and meaning:**
| Icon | id | Meaning |
|---|---|---|
| Doc with edit | `icon-doc-edit` | editing a design doc |
| Send for review | `icon-send-review` | sending to LLM review |
| Issue | `icon-issue` | a tracker issue |
| Pull Request | `icon-pull-request` | a PR on GitHub/GitCode |
| Patch/diff | `icon-patch` | applying a patch |
| LLM review | `icon-llm-review` | a model's comment or verdict |
| Approve | `icon-approve` | review approved |
| Comment | `icon-comment` | discussion thread |
| Sync | `icon-sync` | repository sync status |
| Repository | `icon-repo` | link to a repository |
| History | `icon-history` | version/change history |
| Settings | `icon-settings` | configuration |

---

## 6. Shape, spacing, radius

```css
--radius-sm: 8px;   /* chips, inputs */
--radius-md: 12px;  /* cards */
--radius-lg: 20px;  /* modals, large blocks */
--radius-full: 999px; /* pill badges */

--space-1: 4px;  --space-2: 8px;  --space-3: 12px;
--space-4: 16px; --space-5: 24px; --space-6: 32px; --space-7: 48px;
```

---

## 7. Component patterns

**Primary button**
```css
.btn-primary {
  background: var(--signal);
  color: #05130F; /* dark text on the bright fill keeps contrast in both themes */
  border-radius: var(--radius-sm);
  padding: var(--space-2) var(--space-4);
  font: 700 0.9375rem var(--font-display);
}
.btn-primary:hover { background: var(--signal-strong); }
.btn-primary:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; }
```

**Diff block**
```css
.diff-add    { background: var(--diff-add-bg);    color: var(--diff-add); }
.diff-remove { background: var(--diff-remove-bg); color: var(--diff-remove); }
.diff-line   { font: 400 0.875rem var(--font-mono); padding: 2px var(--space-2); }
```

**Review status chip**
```css
.chip { border-radius: var(--radius-full); padding: var(--space-1) var(--space-3);
        font: 700 0.75rem var(--font-display); }
.chip--pending  { background: var(--accent-amber-bg); color: var(--accent-amber); }
.chip--approved { background: var(--signal-tint);      color: var(--signal-strong); }
.chip--rejected { background: var(--diff-remove-bg);   color: var(--diff-remove); }
```

**Card**
```css
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow);
}
```

---

## 8. Copy rules

- Name an action with one active verb: "Send for review," "Approve," "Apply patch."
- The confirmation toast reuses the same verb in the past tense: "Send for review" → "Sent for review."
- Errors state what happened and what to do about it, no apology and no jargon in the first line (details can live in a second line or a disclosure).
- Empty states are an invitation to act, not a statement of absence: "No open PRs yet — connect a repository" rather than "List is empty."

---

## 9. Pre-ship checklist for any screen

- [ ] Every color comes from a token (`--bg / --surface / --text- / --signal / --diff- / --accent-amber`) — no raw hex in code.
- [ ] No purple or indigo tone appears anywhere, including shadows and disabled states.
- [ ] The screen has been checked in both themes (`data-theme="light"` and `"dark"`).
- [ ] Focus is visible (`:focus-visible`), text contrast is ≥ 4.5:1.
- [ ] Icons come only from `gaopulse-icons.svg`, use `currentColor`, no ad-hoc custom icons without reason.
- [ ] Diffs/patches use `--diff-add` / `--diff-remove`, not the general `--signal`/`--accent-amber`.
