# Gmail AI Filter Suggester (Userscript)

Userscript for Gmail that adds a one-click button:

- opens current email
- analyzes message text with AI
- suggests multiple Gmail filter query strings (semantic, not sender-only)
- lets you copy query or open Gmail search instantly

## Why this project

Gmail has filters, but it does not natively provide AI suggestions from message body text in one click.
This script fills that gap.

## What it does

- Adds floating buttons in Gmail: `AI filter rules` and `Settings`
- Extracts subject + sender + message body from currently opened email
- Calls OpenAI-compatible chat endpoint (default OpenRouter)
- Requests strict JSON with several Gmail queries
- Filters out sender-only rules like `from:someone@example.com`
- Displays rule cards with:
  - query string
  - reason
  - `Copy query`
  - `Open Gmail search`

## Install

1. Install Tampermonkey (or Violentmonkey)
2. Create new userscript
3. Paste file content from `gmail-ai-filter-suggester.user.js`
4. Save script
5. Open `https://mail.google.com`

## Default config (free)

In settings, default profile is:

- `API Base URL`: `https://openrouter.ai/api/v1`
- `Model`: `openrouter/free`

This routes requests through OpenRouter free model router.

## OpenCode / OhMyOpenCode alignment

The script includes presets inspired by free fallbacks used in OhMyOpenCode model requirements:

- `opencode/kimi-k2.5-free`
- `opencode/minimax-m2.5-free`
- `google/gemini-3-flash` (shown as fallback context)

Evidence used while building this project:

- `C:\Users\zap\projects\oh-my-opencode\src\shared\model-requirements.ts`
- `C:\Users\zap\projects\oh-my-opencode\src\tools\delegate-task\constants.ts`

OpenCode default resolution behavior reference:

- https://opencode.ai/docs/models/#loading-models
- https://github.com/anomalyco/opencode/blob/3ebebe0a96de5ec4757de12a21cb9f933e0fbba0/packages/opencode/src/provider/provider.ts

## Usage

1. Open a concrete email thread in Gmail
2. Click `AI filter rules`
3. Get 3-8 suggested query rules
4. Copy query or open Gmail search
5. In Gmail search UI, click filter creation options to save it as a real filter

## Settings

- API Base URL
- API key
- model ID
- number of rules per click (3-8)
- timeout
- optional sender as secondary criterion

## Privacy

This script sends email text to your configured model endpoint.
Do not use on sensitive mail unless your endpoint and policy are acceptable for that data.

## Notes

- Gmail DOM changes can affect extraction selectors over time
- If extraction fails, open message fully and retry
- If model returns malformed output, switch model or retry
