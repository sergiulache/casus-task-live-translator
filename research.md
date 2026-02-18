# Research: Live Document Translator — Codebase Map

## Project Overview

A pnpm monorepo (`pnpm@10.0.0`) with Turborepo orchestration (`turbo@2`). Two apps live under `apps/`:

- `apps/frontend` — React 18 + Vite 5 + Tailwind CSS v4
- `apps/backend` — Express 4 + TypeScript + tsx

Root commands:
- `pnpm dev` → `turbo run dev --parallel` (starts both apps concurrently, no caching)
- `pnpm build` → `turbo run build` (with dependency ordering)

---

## Directory Layout

```
/
├── package.json              # Root: turbo dev/build/start
├── pnpm-workspace.yaml       # Workspace: apps/*
├── turbo.json                # dev: no-cache + persistent; build: ^build
├── tsconfig.base.json        # Shared TS config (ES2022, ESNext modules, strict)
├── apps/
│   ├── frontend/             # React app (port 5173)
│   └── backend/              # Express API (port 3000)
└── docs/
    ├── design.png            # Reference UI mockup
    └── design-tokens.md      # Color/font tokens
```

---

## Frontend (`apps/frontend`)

### Dependencies

| Package | Version | Role |
|---|---|---|
| react | ^18.3.1 | UI library |
| react-dom | ^18.3.1 | DOM renderer |
| tailwindcss | ^4.1.16 | Styling (v4 via Vite plugin) |
| @tailwindcss/vite | ^4.1.16 | Vite integration for Tailwind v4 |
| @vitejs/plugin-react | ^4.3.1 | Babel/React Fast Refresh |
| vite | ^5.3.4 | Build + dev server |

No state management libraries, no fetch libraries, no component libraries — pure React + Tailwind.

### Key Files

**`index.html`** — Standard Vite HTML entrypoint, mounts `#root`, loads `src/main.tsx`.

**`src/main.tsx`** — Renders `<App />` into `#root` via `ReactDOM.createRoot`, wrapped in `<React.StrictMode>`.

**`src/index.css`** — Single line: `@import "tailwindcss";` (Tailwind v4 approach).

**`src/App.tsx`** — Currently a minimal shell:
```tsx
export default function App() {
  return (
    <div className="min-h-screen bg-slate-100 py-12 px-4 text-slate-900">
      <main className="mx-auto flex max-w-3xl flex-col gap-8 rounded-2xl bg-white p-10 shadow-lg">
        <header className="space-y-3 text-center">
          <p className="text-sm uppercase tracking-widest text-slate-500">
            Welcome to Casus
          </p>
        </header>
      </main>
    </div>
  );
}
```
No state, no API calls, no document rendering.

**`vite.config.ts`** — Dev server on port 5173. **Critical proxy rule:**
```ts
proxy: { "/translate": "http://localhost:3000" }
```
All requests from the frontend to `/translate` (and any sub-paths) are forwarded to the backend at `http://localhost:3000`.

**`tsconfig.json`** — Extends root base config, adds `"jsx": "react"` and `vite/client` types.

---

## Sample Document (`apps/frontend/src/sampleDoc.json`)

### Schema

```ts
{
  paragraphs: Array<{
    id: string;          // "p1" through "p29"
    text: string;        // Full paragraph text
    styles: string[];    // Array of Tailwind CSS class names
  }>
}
```

### Content

29 paragraphs total. The document is a **Mutual Non-Disclosure and Data Processing Addendum** (legal NDA).

**Heading paragraphs** (Tailwind styles: `text-2xl`/`text-3xl`, `font-semibold`, `text-slate-900`):
- p1: Document title
- p3, p5, p7, p9, p11, p13, p15, p17, p19, p21, p23, p25, p27: Section headings (1–13)

**Body paragraphs** (Tailwind styles: `text-base`, `text-slate-700`):
- p2, p4, p6, p8, p10, p12, p14, p16, p18, p20, p22, p24, p26, p28, p29

### Placeholders (`{{TOKEN}}` pattern)

Placeholders that must be preserved verbatim through translation:

| Token | Example paragraph |
|---|---|
| `{{EFFECTIVE_DATE}}` | p2, p22 |
| `{{COMPANY_NAME}}` | p2 |
| `{{COMPANY_ADDRESS}}` | p2 |
| `{{COUNTERPARTY_NAME}}` | p2 |
| `{{WEBSITE_URL}}` | p4 |
| `{{DATA_ROOM_ID}}` | p8 |
| `{{CASE_REF_NO}}` | p8, p28 |
| `{{NOTICE_EMAIL}}` | p14, p28 |
| `{{SECURITY_CONTACT_EMAIL}}` | p18 |
| `{{LEGAL_ENTITY_ID}}` | p24 |
| `{{COMPANY_DOMAIN}}` | p28 |
| `{{DPO_EMAIL}}` | p28 |
| `{{SIGNATURE_DATE_ISO}}` | p29 |
| `{{SIGNATURE_DATE_LOCAL}}` | p29 |
| `{{SIGNATORY_NAME_A}}` | p29 |
| `{{SIGNATORY_NAME_B}}` | p29 |

### Other Preserved Content

**URLs:**
- `https://trust.example.com/security` (p16)
- `https://status.example.com` (p18)
- `https://www.example.com/contact?ref={{CASE_REF_NO}}` (p28)

**Legal references** (should be preserved or carefully handled):
- `Art. 4(1) GDPR` (p6)
- `Art. 337 CO`, `§ 203 StGB` (p14)
- `Art. 261 CPC` (p26)
- `ISO/IEC 27001:2022`, `SOC 2 Type II` (p16)

**Monetary amounts:**
- `CHF 48,500.00`, `CHF 250,000.00`, `CHF 25,000.00`, `125%` (p24)

**Dates:**
- `2026-01-15` (p2), `15/02/2027` (p20)

---

## Backend (`apps/backend`)

### Dependencies

| Package | Version | Role |
|---|---|---|
| express | ^4.19.2 | HTTP server |
| cors | ^2.8.5 | CORS middleware |
| dotenv | ^16.4.5 | Environment variable loading |
| tsx | ^4.19.0 | TypeScript execution for dev |

**No AI/LLM SDK is installed.** The `.env.example` specifies `OPENAI_API_KEY=provided!`, signaling intent to use OpenAI, but the `openai` npm package is not yet in `package.json` or installed.

### Server Entry (`src/index.ts`)

- Loads `.env` via `dotenv/config`
- Creates Express app
- Applies `cors()` (open CORS — all origins)
- Applies `express.json({ limit: "2mb" })`
- Mounts the router
- Listens on `PORT` env variable, defaulting to `3000`

### Router (`src/router.ts`)

Two routes defined:

**Active route:**
```ts
router.post("/translate", async (req, res) => {
  res.json({ status: "not_implemented", message: "Add non-streaming translation logic here." });
});
```

**Commented-out SSE scaffold:**
```ts
/* router.post("/translate/stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.end();
}); */
```

The SSE route is commented out but its headers are already outlined — `text/event-stream`, `no-cache`, `keep-alive`. The route path would be `/translate/stream`. Because the Vite proxy is set to `{ "/translate": "http://localhost:3000" }`, the proxy would also forward `/translate/stream` to the backend.

### Environment

`.env.example`:
```
PORT=3000
OPENAI_API_KEY=provided!
```
The actual `.env` file is gitignored. The key name `OPENAI_API_KEY` confirms the expected LLM provider.

---

## Design Reference (`docs/design.png`)

The mockup shows a **two-panel side-by-side layout**:

### Top Bar
- App logo/name ("Casus") at top left
- Current file name (shown as `NDA_Mutual_Vertex_v4.pdf`)
- "Translation Progress" label with a percentage indicator
- Language selector dropdown (showing "English (Source)" → "German")
- "Processing" status indicator (button-like, accent-colored)

### Main Content: Two Columns

**Left column — "Original Document"**
- Each paragraph rendered in sequence
- Paragraphs show their original English text
- Some paragraphs have a status badge ("STARTED") indicating translation is in progress

**Right column — "[Language] Translation"** (e.g., "German Translation")
- Translated text appears paragraph by paragraph as it completes
- Preserved `{{TOKEN}}` placeholders are rendered with distinct visual treatment (appear highlighted/orange)
- Some paragraphs show "CONTENT DONE" badge when translation of that paragraph finishes
- Paragraphs waiting to be translated appear empty or dimmed

### Typography in Design
The design uses serif fonts for document text (matching the design-tokens: Crimson Pro for body, Playfair Display for headings).

---

## Design Tokens (`docs/design-tokens.md`)

### Fonts (Google Fonts)
| Variable | Font | Usage |
|---|---|---|
| `--font-ui` | Inter | UI chrome (buttons, labels, badges) |
| `--font-heading` | Playfair Display | Document section headings |
| `--font-body` | Crimson Pro | Document body text |
| `--font-mono` | JetBrains Mono | Monospace (code, tokens) |

Google Fonts URL provided:
```
https://fonts.googleapis.com/css2?family=Crimson+Pro:ital,wght@0,300;0,400;0,500;0,600;1,400&family=Inter:wght@300;400;500;600&family=JetBrains+Mono:wght@400;500&family=Playfair+Display:wght@400;600;700&display=swap
```

### Colors
| Variable | Value | Usage |
|---|---|---|
| `--color-canvas` | `#f7f7f5` | Page background |
| `--color-surface` | `#ffffff` | Card/panel surface |
| `--color-surface-alt` | `#f8fafc` | Alternate surface |
| `--color-text-primary` | `#0f172a` | Primary text |
| `--color-text-body` | `#1e293b` | Body text |
| `--color-text-muted` | `#94a3b8` | Muted/secondary text |
| `--color-border` | `#cbd5e1` | Borders |
| `--color-accent` | `#ea580c` | Accent (orange) — used for CTA, placeholders, progress |
| `--color-accent-hover` | `#c2410c` | Accent hover state |

---

## Network/API Contract (Current State)

### Active Endpoint
```
POST /translate
Body: (undefined — not_implemented stub)
Response: { status: "not_implemented", message: "..." }
```

### Proxy Routing
```
Frontend (port 5173) → /translate → Backend (port 3000) /translate
Frontend (port 5173) → /translate/stream → Backend (port 3000) /translate/stream
```

The proxy covers any path starting with `/translate` (exact match behavior in Vite: all requests to `/translate` and subpaths are forwarded).

---

## What Is Installed vs. What Is Referenced

| Item | Status |
|---|---|
| OpenAI SDK (`openai` npm package) | **NOT installed** — referenced only in `.env.example` |
| Streaming infrastructure | **Commented-out scaffold** in router.ts |
| Document rendering | **Not implemented** — App.tsx is a bare shell |
| Language selector UI | **Not implemented** |
| Translation progress UI | **Not implemented** |
| sampleDoc.json | **Exists and fully defined** — 29 paragraphs |
| Design tokens | **Defined** in docs, not applied to CSS |
| Google Fonts | **Listed** in design-tokens.md, not imported anywhere |
