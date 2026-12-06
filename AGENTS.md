<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Habit progress is derived, never stored: `src/lib/habit-engine.ts` recomputes the balance from `start_date` + check-in dates on every read (marked day +1, past unmarked day −1, clamped to ±goal), so no scheduled job is needed for the automatic regression.
- Summit-day counts are derived in the habit engine alongside balance; list filters use the current established phase, so presentation never persists mastery or changes achievement rules.
- Dates are the user's local calendar day (`YYYY-MM-DD`), computed in the browser; habit pages live under `_authenticated` (client-only) for that reason.
- Habit data is read/written from the browser client with owner-scoped RLS; there are no server functions for habits.
- PWA: manifest is hand-written in `public/manifest.json`; `vite-plugin-pwa` (generateSW, `manifest: false`, `injectRegister: null`) only emits `/sw.js`, and `src/lib/pwa-register.ts` is the sole registrar — it refuses dev, iframes and Lovable preview hosts so stale workers never break the preview.
- Badges are derived, never stored: `src/lib/badges-engine.ts` recomputes tiers (Bronce→Ónice) and epic multipliers from habit states on every read, same as the balance.
- Badge artwork uses browser-safe BadgeMedallion and BadgeFrame SVG components with per-family rank outlines, unique gradient IDs and CSS material tokens; this keeps illustrations lightweight and separate from achievement rules.
- Medal decoration is clipped to each family's current rank outline without a fixed glass overlay, so decoration fits the evolving silhouette.
- Main-menu touch navigation lives in use-menu-swipe with a pure direction resolver; capture handlers accept button/link origins and suppress swipe-generated clicks, while open dialogs, editable fields, detail routes, vertical scroll and independently scrolling tools remain excluded to prevent accidental actions.
- Main-menu links and swipes share menu-transition direction options for native View Transitions; only the outlet slides, reduced motion disables animation, and unsupported browsers keep ordinary navigation without duplicating live pages.
- Habit guidance is isolated in HabitRecommendations and opened only through the header's HabitGuideButton sheet, with linked sources and separate practical advice and scientific evidence; the landing and habit form stay uncluttered and educational copy never changes habit calculations.
- Badge rank inspection is local presentation state through badge-inspector, with per-rank narratives in badge-lore; it returns lore only for earned ranks and never changes achievement counts or unlock thresholds, keeping narrative evolution separate from achievement rules.
