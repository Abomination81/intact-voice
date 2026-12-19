# IntactVoice

[Try the browser demo](https://abomination81.github.io/intact-voice/) · [Local setup](#quick-start) · [GPU workers](deploy/README.md) · [MIT license](LICENSE)

IntactVoice rewrites English drafts and checks the result against the source. It can also highlight writing patterns, compare detector scores by sentence and build a writing profile from samples you provide.

Start with the phrase checker. It works offline after installation. The full rewrite pipeline uses an OpenAI writer and separate model workers. **Review generated drafts before publishing.** The model can introduce fragments, and selection can favor a lower detector score over clearer writing. Scores cannot establish authorship.

## Quick start

Install Node.js 24 or newer and Python 3. Use a shell where `python3` is on your path.

```sh
git clone https://github.com/Abomination81/intact-voice.git
cd intact-voice
npm ci
npm run preview
```

The example flags “seamless” and “streamline” in a sample booking announcement. To check your own text, pass a file or use standard input.

```sh
npm run preview -- draft.txt
echo 'We built a seamless booking system.' | npm run preview -- -
```

The CLI runs local writing rules without a database, GPU or API key. It prints the supplied text, so keep terminal logs private. The [Pages demo](docs/) uses a subset of these rules in the browser. Neither preview requests a model rewrite.

## How a rewrite works

1. The [engine](engine/src/pipeline/rewrite.ts) cleans formatting and asks the writer to plan a draft around the source facts.
2. It splits prose into passages of about 150 words and keeps code, headings and tables separate. The local 12B model generates four initial alternatives in standard mode or six in deep mode. Light mode skips that model.
3. Filters reject damaged or truncated passages. MELD, Vanguard and Desklib score the remaining drafts. The writer reviews quality and factual changes.
4. The engine reassembles the draft, checks the full document and can retry weak passages. A strict rewrite can fail if it changes a fact. Check the returned status before using its text.

## Run the model CLI

[Model setup](deploy/README.md) covers Python packages, llama.cpp and private GPU endpoints. Weights are downloaded separately. Detection uses local models. Rewriting and voice analysis use the OpenAI API and require access to the [configured writer](engine/src/lib/writer.mjs). API calls can cost money.

```sh
cp .env.example .env.local
# Configure your own services in .env.local before running the relevant commands.
npm run cli -w engine -- detect ../draft.txt
npm run cli -w engine -- rewrite ../draft.txt --strength standard --fidelity strict
npm run cli -w engine -- voice ../sample1.txt ../sample2.txt
```

These commands run inside the engine workspace. Paths above refer to input files in the repository root. Keep personal drafts outside version control.

## Run the dashboard and API

Install Docker and the Supabase CLI. Start a fresh local project from this directory with `supabase start`. It applies the migrations under [supabase/](supabase/).

- Copy [.env.example](.env.example) to `.env.local` if you have not created it yet. Copy [web/.env.example](web/.env.example) to `web/.env.local`.
- Use your local project's publishable key for `SUPABASE_PUBLISHABLE_KEY` in the root file and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the web file. The browser receives every variable prefixed with `NEXT_PUBLIC_`. Keep private keys in the engine only.
- Run `npm run dev:engine` and `npm run dev:web` in separate terminals. Open [the dashboard](http://127.0.0.1:3411/dashboard) or [API docs](http://127.0.0.1:3411/docs). The API listens on port 8710.
- Use the dashboard’s test environment for simulated model results. Live app trials require an OAuth provider. Email-only local login does not enable a live trial. Use the CLI to run your own rewrites without billing.

The web app includes example pricing, policies and sign-in flows. Configure your own settings and replace that content before hosting it. The GitHub Pages site serves only the static files in [docs/](docs/). It runs no account, payment or inference services.

## Development

| Command | Purpose |
| --- | --- |
| `npm test` | Contract and engine tests. Database cases require an isolated local Supabase instance. |
| `npm run test:web` | Web client behavior tests |
| `npm run typecheck -w engine` | TypeScript checks |
| `npm run lint -w web` and `npm run build -w web` | Check and build the Next.js app |
| `npm run pages:rules` | Refresh the browser rules after changing [signals](engine/src/signals.ts) |
| `python3 -m http.server 8000 --bind 127.0.0.1 -d docs` | Preview GitHub Pages locally |

Use a disposable database for integration tests. They write and delete fixtures. Never point them at production. See [CONTRIBUTING.md](CONTRIBUTING.md) for a short checklist.

## License

[MIT](LICENSE) for project code. [Third-party notices](THIRD_PARTY.md) cover included assets and adapted code. [Model licenses](deploy/MODEL-LICENSES.md) apply separately to downloaded weights.
