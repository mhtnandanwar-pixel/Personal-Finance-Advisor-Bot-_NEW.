# Pennywise AI — implementation plan

## Product and architecture

A web-based personal finance helper with an editable monthly budget dashboard and conversational advisor. C is the source of truth for deterministic budget calculations; a small Node.js HTTP server compiles/executes the C module, serves the interface and securely proxies advisor prompts to the built-in Manus LLM when available. Browser code is plain HTML, CSS and JavaScript. The browser also generates a one-page PDF budget report locally from the latest C summary, without uploading the report to a PDF service. No login, connected bank accounts or persistent financial data are included in this first version. The app does not persist budget records or chat history. When chat is used, the user's question and current budget summary are sent to the built-in AI service to generate a reply; the interface discloses this and warns users not to include credentials or account identifiers. If platform AI credentials are unavailable, the interface must say so rather than claim a human or AI has responded.

## Project structure

- `public/index.html` — semantic dashboard, budget form, insights and chatbot.
- `public/styles.css` — responsive paper-and-botanical visual system.
- `public/app.js` — state, chart rendering, API calls, chat, locally generated PDF export and accessible interaction.
- `public/manus-routes.json` — declared page routes before server startup.
- `core/finance_core.c` — validated JSON-in/JSON-out financial estimates (monthly cash flow, savings rate, essential/flexible totals, yearly pace and goal progress).
- `server.js` — Node built-in HTTP static/API server; executes the C core and calls the Manus LLM server-side without exposing credentials.
- `package.json` — scripts for compile/start/build; no runtime framework dependencies.
- `app.config.ts` — project logo metadata.
- `Dockerfile` — multi-stage production image; compiles the C calculator and runs the Node HTTP server.

## Design

Three style directions and sampled low-probability alternatives: **Paper Garden** 0.86 (selected); Ledger After Dark 0.08; Cobalt Observatory 0.06.

- **Design Movement:** Tactile editorial budgeting journal, with contemporary botanical restraint.
- **Core Principles:** Warm and legible; calm over alarm; show how a number was derived; keep the user's financial inputs private and editable.
- **Color Philosophy:** Oat-paper surfaces and evergreen controls make money feel approachable and grounded; muted terracotta marks attention without panic; sage charts distinguish spending from saving.
- **Layout Paradigm:** A spacious left-anchored workspace with a compact navigation rail, broad balance overview and asymmetrical ledger/chart panels; the advisor is a contextual sidecar, not a full-screen wizard.
- **Signature Elements:** Fine paper grain; small leaf/seed-shaped category markers; hand-drawn-feeling savings progress arc.
- **Interaction Philosophy:** Direct manipulation of monthly figures updates every derived insight immediately; chat stays optional and transparent about whether live AI is available.
- **Animation:** Restrained 160–220ms transitions for tab changes, button feedback and number updates; no looping or blocking motion, respect reduced-motion preferences.
- **Typography System:** Manrope for headings and interface, system sans fallback for body; tabular numerals for money; large totals use a clear editorial weight, labels stay small but high contrast.
- **Brand Essence:** A grounded, private-first money companion for everyday planners; warm, clear, practical.
- **Brand Voice:** Reassuring and specific, never prescriptive. Examples: “A little more room in your month.” “Here’s what changed, and why.”
- **Wordmark & Logo:** “pennywise” lowercase in a custom-feeling Manrope wordmark paired with a simple two-leaf coin mark.
- **Signature Brand Color:** Botanical evergreen `#52745B`.

## Material constraints

- Use no financial-account integration and do not collect credentials or identifiers.
- All calculations are estimates based on user-entered values; display an educational, not regulated financial/investment advice notice.
- AI calls use only server-held `MANUS_API_URL` and `MANUS_API_KEY`, with a constrained advice prompt, bounded inputs, timeout and visible error states. Do not fabricate successful AI responses.
- The initial app is a single-page route (`/`), serves on configured Preview port 3000, and uses Node built-ins plus a compiled C executable.
