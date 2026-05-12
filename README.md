# RelayBench

RelayBench is an open-source dashboard for benchmarking OpenAI-compatible relay endpoints with real Codex-style skill workflows.

Instead of sending a generic test prompt, RelayBench reads local `SKILL.md` files, builds a more realistic task context, and compares relay performance using:

- first-token latency
- total response time
- output tokens
- tokens per second
- success rate and recent failure logs

## What It Does

- Discovers local skills from `~/.codex/skills` and `~/.agents/skills`
- Stores relay endpoints locally with `Base URL + API Key`
- Supports preset models and custom model IDs per relay
- Runs single-station and batch relay tests
- Records recent benchmark history with skill, model, and timing metrics
- Provides a simple dashboard for comparing relay quality under realistic task prompts

## Tech Stack

- Next.js 16
- React 19
- TypeScript

## Local Development

```bash
npm install
npm run dev
```

Open:

- `/` for the overview dashboard
- `/stations` for the relay tester

## Benchmark Rules

- Uses OpenAI-compatible `/models` and `/chat/completions`
- Builds prompts from local skill metadata: `name`, `description`, and headings
- Supports two scenarios:
  - `basic`: short output, quick handshake check
  - `complex`: longer output, closer to real usage
- Saves recent benchmark logs locally in `data/`

## Data Storage

Runtime data is stored locally and intentionally not committed:

- `data/stations.json`
- `data/logs.json`

The app will create those files automatically on first run.

## Roadmap Ideas

- Skill-specific ranking views
- Multi-run aggregation and relay recommendations
- More realistic prompt templates per workflow type
- Exportable benchmark reports
