# DECISIONS.md

## What I prioritized

**Per-paragraph streaming for visible progress.** The core trust problem is opacity — users don't know if anything is happening. Translating paragraphs one-by-one via sequential OpenAI calls means the first result appears in ~1 second, and the user watches the document fill in live. A single-batch call would take 15–25 seconds with nothing to show for it.

**Graceful per-paragraph error isolation.** Each paragraph is wrapped independently. If one fails, the rest continue translating. The failed paragraph shows an ERROR badge and falls back to the original text, keeping the document readable.

**Token/legal preservation via prompt engineering.** The system prompt explicitly prohibits modifying `{{TOKEN}}` placeholders, legal references (Art. X, § X, ISO codes), currencies, dates, and URLs. `temperature: 0.1` keeps output as deterministic as possible. The orange highlight in the UI makes any violation immediately visible.

**SSE over POST body.** The native `EventSource` API only supports GET, which would require encoding 29 paragraphs of legal text as query parameters. Using `fetch` + `ReadableStream` with a POST body is cleaner and has no URL length limits.

---

## What I intentionally skipped

- **Retry logic** — a failed paragraph shows an error badge; retrying adds complexity for marginal benefit in a demo context.
- **Within-paragraph token streaming** — streaming individual characters per paragraph requires more complex state management for small UX gain.
- **Translation caching** — not needed for a single fixed document.
- **Abort/cancel button** — out of scope for the timebox.
- **Unit/integration tests** — traded for shipping a working end-to-end flow.
- **Scroll sync** between columns — the columns scroll independently; sync would add complexity.

---

## Key tradeoffs and risks

**Riskiest assumption: the model faithfully preserves `{{TOKEN}}` patterns.** Mitigation: strict prompt rules + `temperature: 0.1` + orange highlight makes violations visible. If a token gets corrupted, the reviewer sees it immediately. For production, a post-processing validation step would catch this programmatically.

**Latency to full completion is ~20–30 seconds** (29 sequential API calls × ~0.8s each). Acceptable because perceived latency (time to first visible output) is ~1 second — the document feels responsive immediately.

**gpt-4o-mini** was chosen over gpt-4o for speed and cost. The quality is sufficient for legal translation at this fidelity level. Upgrading is a one-line change in `router.ts`.

**No authentication on the backend.** The API key lives in `.env` server-side and is never exposed to the client. Fine for a local demo; production would need rate limiting and auth middleware.
