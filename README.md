<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/bridge.svg">
  <img src="./docs/assets/bridge.gif" width="100%" alt="Purrgress. A train crosses the river at dusk. As it reaches the far bank, the cat smiles and the name changes to Purrfect.">
</picture>

# Purrgress

**A cozy, open-source project tracker.** Make a plan yourself or bring one from an AI chat.

[Open Purrgress](https://iamducnhat.github.io/purrgress/?lang=en) · [Try the last task](https://iamducnhat.github.io/purrgress/?lang=en&theme=calico-cat&mode=dark&show=finish#demo) · [Host your own](./docs/HOSTING.md) · [Tiếng Việt](./README.vi.md)

You’ve picked 18 photos for a book. Two people still need to give you permission to print their pictures. While you wait, you can choose the paper. Once they say yes, you can narrow the selection to 12.

Purrgress shows who’s waiting for whom and what you can start next. Tick the last task in the sample book and watch the cat.

<picture>
  <source media="(max-width: 540px)" srcset="./docs/assets/phone.jpg">
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/night.jpg">
  <img src="./docs/assets/day.jpg" alt="Hanoi After 10 PM in English. The four-week photo book project has one task done and two waiting on permission to print.">
</picture>

## Bring a plan from a chat

1. Choose **Import JSON** and **Copy AI prompt**. Paste the prompt into your usual AI chat, add your brief and answer any questions.
2. Drop the JSON file into Purrgress or paste the reply. Check the dates, assignments and dependencies. If the file has errors, **Copy repair instructions** gives you a short list to take back to the same chat.
3. Open **Project preview**. Edit the tasks until the plan looks right, then choose **Create project**.

To start from scratch, choose **Create project**. You can add tasks yourself or use **Plan with AI** to turn your dates, team and goals into a prompt. The browser app needs no API key. Check what you’re sharing before you paste a brief into a chat.

## Choose a language

Use the globe in the top bar to change the interface. The project language sets the default period names and the language of the planning prompt. Switching the interface leaves your tasks and notes alone.

The prompts are also available as text files.

[English](./docs/ai/EXTERNAL-PROMPT.en.txt) · [Tiếng Việt](./docs/ai/EXTERNAL-PROMPT.txt) · [日本語](./docs/ai/EXTERNAL-PROMPT.ja.txt) · [한국어](./docs/ai/EXTERNAL-PROMPT.ko.txt) · [简体中文](./docs/ai/EXTERNAL-PROMPT.zh-Hans.txt) · [Français](./docs/ai/EXTERNAL-PROMPT.fr.txt) · [Español](./docs/ai/EXTERNAL-PROMPT.es.txt) · [Português](./docs/ai/EXTERNAL-PROMPT.pt.txt)

## Count what matters

- Tick a checkbox when the printer approves the proof.
- Move a slider as you retouch each of the 12 photos.
- For a job like finishing the book, count pages with a slider and group the print and delivery checks in the same task.

[Try a task with both controls](https://iamducnhat.github.io/purrgress/?lang=en&theme=tabby-cat&show=progress#demo) or inspect the [sample JSON](./contracts/examples/tracking.json). Switch between the list, board and dependency graph. The same project works in all six cat themes. Tabby and Calico can follow your device’s light or dark setting.

## Keep a copy

The browser app saves projects in the current browser profile on this site. Clearing site data or closing a private session can erase them. Use **Export JSON** to keep a backup or move a project to another device. Sample edits reset on reload.

A project file contains your board, including descriptions and names. It leaves out account access and invitations. Treat the file as private.

## Run it locally

Use Node.js 24 and npm. From the source directory, run

```sh
npm ci --ignore-scripts
npm run build:web
npm run preview:web
```

Open [the local app](http://127.0.0.1:4784/purrgress/). The `out/` directory is the whole browser edition. It needs a static web server and no database.

For shared boards, use the [Next.js and Supabase guide](./docs/HOSTING.md). The optional local server also lets an [MCP agent](./docs/ai/LOCAL.md) propose a draft for your review. You can keep using JSON on any edition.

[Project file format](./docs/engineering/IMPORT.md) · [Contributing](./CONTRIBUTING.md) · [Checks](./docs/qa/RESULTS.md) · [Security](./SECURITY.md) · [Release notes](./CHANGELOG.md)

Made by [Nguyen Duc Nhat](https://github.com/iamducnhat). [MIT license](./LICENSE) · [Artwork, fonts and dependencies](./THIRD_PARTY.md)
