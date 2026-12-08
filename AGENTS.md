# Visual Design Guardrails: Human-Crafted Minimalism (Apple & Awwwards Standards)

All frontend modifications in this repository must strictly adhere to human-crafted, understated minimalist design principles:

### 1. Strictly Prohibited AI-Generated Clichés
* **NO rainbow text gradients**: Do NOT use `text-transparent bg-clip-text bg-gradient-to-r ...` or multi-stop gradient headings.
* **NO colored background glow orbs**: Do NOT insert decorative `blur-3xl`, `bg-emerald-600/10`, or floating colored radial circles.
* **NO heavy glassmorphism**: Avoid exaggerated `backdrop-blur-2xl` with glowing tinted shadows (`shadow-emerald-900/40`).
* **NO fluorescent confetti palettes**: Do not mix amber, purple, cyan, and green badges in the same grid. Use neutral zinc badges for metadata, reserving green solely for verified/approved status.
* **NO universal `font-black` (900)**: Avoid aggressive heavy weights on general headings. Use `font-semibold` (600) or `font-medium` (500).

### 2. Mandatory Minimalist Standards
* **Surfaces**: Crisp neutral backgrounds (`bg-white` / `bg-zinc-50` or dark `bg-zinc-950`).
* **Borders**: 1px crisp hairlines (`border-zinc-200/80` or `border-zinc-800/80`) over heavy shadows.
* **Typography**: Clean neo-grotesque sans-serif (Inter / SF Pro), negative letter-spacing on display headlines (`tracking-tight`), normal tracking on body copy, subtle positive tracking on uppercase micro-labels (`tracking-wider text-[11px] font-medium`).
* **Tabular Numbers**: Always use `font-mono tabular-nums` for clocks, dates, currency, and IDs to prevent layout shift.
* **Action Components**: High-contrast solid monochromatic buttons (`bg-zinc-900 text-white hover:bg-zinc-800` or ghost hairline borders).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
