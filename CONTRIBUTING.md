# Contributing to Purrgress

A useful bug report can start with one sentence. “I checked the last box on my phone and the next task stayed locked.” Include a few steps that reproduce it on a [sample plan](contracts/examples) and the browser you used. English and Vietnamese are both welcome.

## Running the app

Use Node.js 22.13 or newer. The workflows use Node 24.

```sh
npm ci --ignore-scripts
npm run build:web
npm run preview:web
```

Open [the browser edition](http://127.0.0.1:4784/purrgress/). Run `npm run dev` for the Next.js development server. The static entry and the server both render [Workspace](components/Workspace.tsx). Keep the browser edition usable without environment variables.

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
- If you change the file format, update both validators, their fixtures and the prompt together. [More checks](docs/qa/RESULTS.md) cover Python, PostgreSQL, the account stack and the local Mac planner.
- Keep API keys, stored projects, test accounts and build output out of the repository. Send sensitive reports [privately](SECURITY.md).

Keep a pull request to one change that a reviewer can try. For new artwork and fonts, include the source and redistribution terms.
