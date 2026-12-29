# Contributing to Purrgress

A useful bug report can start with one sentence. “I checked the last box on my phone and the next task stayed locked.” Include a few steps that reproduce it on a [sample plan](contracts/examples) and the browser you used. English and Vietnamese are both welcome.

Before submitting a pull request, check that you can share your changes under [the Apache License, Version 2.0](./LICENSE). Keep any [third-party notices](./THIRD_PARTY.md) with the files they cover.

The public Worker runs without a payment processor or an AI ranking service. Use [the public adapters and test fixtures](docs/REMOTE.md#running-without-subscription-services) when changing those interfaces. Keep production credentials, deployment files, customer data and operator-specific code out of pull requests.

## Running the app

Use Node.js 22.13 or newer. The workflows use Node 24.

```sh
npm ci --ignore-scripts
npm run build:web
npm run preview:web
```

Open [the browser edition](http://127.0.0.1:4784/purrgress/). Run `npm run dev` for the Next.js development server. The static entry and the server both render [Workspace](components/Workspace.tsx). Keep the browser edition usable without environment variables.

## Improving a translation

Open the [sample board in Japanese](http://127.0.0.1:4784/purrgress/?lang=ja#demo) or pick your language with the globe. If a label sounds odd, include the screen, the current wording and your suggested replacement. For a planning issue, tell us which language you used for the project as well.

The Vietnamese phrases in the source are the keys in [the translation files](lib/locales). Edit the value for your language and keep the numbered placeholders. You can move `{0}` to fit the sentence. In `{0} [0:task/tasks]`, the number in brackets selects the singular or plural form. Languages that use one form can leave the brackets out.

[Sample project text](lib/locales/examples) and [AI prompts](docs/ai) live separately. Try a project in a different language from the interface. Switching the interface should leave your own task titles, dates and notes intact.

## Checking a change

```sh
npm run lint
npm run typecheck
npm test
npm run build:web
npm run test:web
npm run build
```

- Try a new board at a phone width and a desktop width. Test keyboard focus, reduced motion, a light theme and a dark theme. Keep the six cat portraits borderless. [CatSticker](components/CatSticker.tsx) draws their outlines.
- Import a file, edit a task, reload and export it. Check an invalid file too. Use made-up data in commits, pictures and issues.
- If you change the file format, update both validators, their fixtures and the prompts together. [More checks](docs/qa/RESULTS.md) cover Python, PostgreSQL, the account stack and the local Mac planner.
- Keep API keys, stored projects, test accounts and build output out of the repository. Send sensitive reports [privately](SECURITY.md).

Keep a pull request to one change that a reviewer can try. For new artwork and fonts, include the source and redistribution terms.
