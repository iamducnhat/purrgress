<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/bridge.svg">
  <img src="./docs/assets/bridge.gif" width="100%" alt="Purrgress. A train crosses the river at dusk. As it reaches the far bank, the cat smiles and the name changes to Purrfect.">
</picture>

# Purrgress

**A cozy project tracker that runs in your browser.** Make a plan yourself or bring one from an AI chat.

[Open Purrgress](https://purrgress.app/?lang=en) · [Product tour](https://purrgress.app/tour?lang=en) · [Roadmap](https://purrgress.app/tour?lang=en#roadmap) · [Host your own](./docs/HOSTING.md) · [Open source](https://github.com/iamducnhat/purrgress/tree/main) · [Tiếng Việt](./README.vi.md)

You’ve picked 18 photos for a book. Linh is waiting for two people to agree to have their pictures printed. While you wait, [help Nam choose the paper](https://purrgress.app/tour?lang=en). Once they say yes, you can narrow the selection to 12.

Want to skip to the ending? [Tick the last task](https://purrgress.app/?lang=en&theme=calico-cat&mode=dark&show=finish#demo) and watch the cat.

<picture>
  <source media="(max-width: 540px)" srcset="./docs/assets/phone.jpg">
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/night.jpg">
  <img src="./docs/assets/day.jpg" alt="Hanoi After 10 PM in English. The four-week photo book project has one task done and two waiting on permission to print.">
</picture>

## Try the photo book

| What do you want to know? | Try it on the sample board |
| --- | --- |
| How far along are the paper tests? | [Move a slider and tick a box](https://purrgress.app/?lang=en&theme=tabby-cat&mode=light&show=progress#demo) in the same task. |
| Who’s waiting for Linh? | [Follow the dependencies](https://purrgress.app/?lang=en&theme=russian-blue&mode=dark&show=map#demo) from the task about permission to print. |
| What does Nam need for layout? | [Check the inputs and outputs](https://purrgress.app/?lang=en&theme=ginger-cat&mode=light&show=io#demo) for each task. |
| Who has time this week? | [Compare assignments](https://purrgress.app/?lang=en&theme=white-pearl&mode=light&show=workload#demo) with each person’s available hours. |
| Can we send the photos to print? | [Open the first milestone](https://purrgress.app/?lang=en&theme=black-cat&mode=dark&show=milestone#demo) to see what’s missing. |

[Try all six cat themes](https://purrgress.app/tour?lang=en#cats) or [inspect the sample JSON](./contracts/examples/tracking.json). Tabby and Calico can follow your device’s light or dark setting.

## Bring a plan from a chat

Share the [planning instructions](https://purrgress.app/plan.en.txt) with your AI chat. If it can’t open links, attach the text file or paste its contents. The public link contains an example. Your own boards stay in your browser.

1. Describe your project and answer any questions. You can also get the same instructions from **Import JSON** → **Copy AI prompt**.
2. Drop the JSON file into Purrgress or paste the reply. Check the dates, assignments and dependencies. If the file has errors, **Copy repair instructions** gives you a short list to take back to the same chat.
3. Open **Project preview**. Edit the tasks until the plan looks right, then choose **Create project**.

To start from scratch, choose **Create project**. You can add tasks yourself or use **Plan with AI** to turn your dates, team and goals into a prompt. The browser app needs no API key. Check what you’re sharing before you paste a brief into a chat.

### Connect an MCP client

In **Import JSON**, copy the MCP address or add `https://www.purrgress.app/mcp` as a Streamable HTTP server. Ask your agent to check the plan and send you a review link. It can’t see or change saved boards. Purrgress receives the plan you send and keeps the encrypted draft for two hours. Anyone with the link can open it. [How the handoff works](./docs/REMOTE.md)

## Choose a language

Use the globe in the top bar to change the interface. The project language sets the default period names and the language of the planning prompt. Switching the interface leaves your tasks and notes alone.

The prompts are also available as text files.

[English](./docs/ai/EXTERNAL-PROMPT.en.txt) · [Tiếng Việt](./docs/ai/EXTERNAL-PROMPT.txt) · [日本語](./docs/ai/EXTERNAL-PROMPT.ja.txt) · [한국어](./docs/ai/EXTERNAL-PROMPT.ko.txt) · [简体中文](./docs/ai/EXTERNAL-PROMPT.zh-Hans.txt) · [Français](./docs/ai/EXTERNAL-PROMPT.fr.txt) · [Español](./docs/ai/EXTERNAL-PROMPT.es.txt) · [Português](./docs/ai/EXTERNAL-PROMPT.pt.txt)

## Keep a copy

[Moving from GitHub Pages?](./docs/HOSTING.md) Export your boards there first, then import the files on the new site. You can opt in to daily counts via **Usage data**. It starts off.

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

<details>
<summary>See an invitation and the owner’s notifications on a shared board</summary>

An invites Linh to edit the photo book. She accepts from the bell. When she finishes a task, An gets a notification.

<p>
  <img src="./docs/assets/invitation.jpg" width="48%" alt="Linh’s invitation to take the editing role as a contributor on the photo book.">
  <img src="./docs/assets/notifications.jpg" width="48%" alt="An’s notifications after Linh accepts her role and finishes a task.">
</p>

</details>

## Roadmap

Undo and a Today view across projects come first. We haven’t set release dates.

| Priority | Features |
| --- | --- |
| Up next | Undo a deletion · Today across projects |
| Later | Project templates · Recurring tasks · Optional accounts |
| Under consideration | Calendar export (.ics) · Comments and mentions on shared boards |

[See the details](https://purrgress.app/tour?lang=en#roadmap) · [Try the roadmap as a project](https://purrgress.app/tour?lang=en&view=roadmap) · [Suggest a feature](https://github.com/iamducnhat/purrgress/issues/new/choose)

[Project file format](./docs/engineering/IMPORT.md) · [Contributing](./CONTRIBUTING.md) · [Checks](./docs/qa/RESULTS.md) · [Security](./SECURITY.md) · [Release notes](./CHANGELOG.md)

Made by [Nguyen Duc Nhat](https://github.com/iamducnhat). [MITNC-1.0](./LICENSE) · [Artwork, fonts and dependencies](./THIRD_PARTY.md)
