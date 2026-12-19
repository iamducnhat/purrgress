<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/bridge.svg">
  <img src="./docs/assets/bridge.gif" width="100%" alt="Purrgress. A train crosses the river at dusk. As it reaches the far bank, the cat smiles and the name changes to Purrfect.">
</picture>

# Purrgress

**A cozy, open-source project tracker.** Plan with any AI. Track at your own pace.

[Open Purrgress](https://iamducnhat.github.io/purrgress/) · [Try the last task](https://iamducnhat.github.io/purrgress/?theme=calico-cat&mode=dark&show=finish#demo) · [Host your own](./docs/HOSTING.md) · [Tiếng Việt](./README.vi.md)

Say you’re making a photo book. You’ve picked 18 pictures, but two people still need to agree to appear in print. You can work on the captions today. The printer has to wait.

Purrgress shows what you can start, who you’re waiting for and what a finished task will unlock. Open the sample book, tick its last task and watch the cat.

<picture>
  <source media="(max-width: 540px)" srcset="./docs/assets/phone.jpg">
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/night.jpg">
  <img src="./docs/assets/day.jpg" alt="The photo book board in Vietnamese. A four-week timeline sits above the task list, with goals and teammates to the left.">
</picture>

## Bring a plan from a chat

The interface is in Vietnamese. Your plan can be in English or Vietnamese.

1. Copy the [English prompt](./docs/ai/EXTERNAL-PROMPT.en.txt) or the [Vietnamese prompt](./docs/ai/EXTERNAL-PROMPT.txt). Add your brief and send it to the assistant you already use. Share only material you’d be comfortable putting in that chat.
2. Choose **Nhập JSON**. Drop in the file or paste the reply. Purrgress checks the dates, people and dependencies before opening a draft.
3. Check the draft. If a task depends on itself, for example, **Nhờ AI sửa tệp** gives you a short list of errors to take back to the same chat. You decide when the plan becomes a project.

You can also start with **Tạo dự án** and plan by hand. If you fill in the dates, people and goals first, **Nhờ AI lập kế hoạch** writes a prompt around those choices. You never need to give the browser app an API key.

## Count what matters

- **One decision.** Tick a task when the print proof gets approved.
- **A quantity.** Move the slider to 7 of 12 photos retouched.
- **A few things at once.** Track page counts and group the checks for print and delivery inside one task.

[Try a task with both controls](https://iamducnhat.github.io/purrgress/?theme=tabby-cat&show=progress#demo) or inspect the [sample JSON](./contracts/examples/tracking.json). Switch between the list, board and dependency graph. The same project works in all six cat themes. Tabby and Calico can follow your device’s light or dark setting.

## Keep a copy

The browser app saves projects in the current browser profile on this site. Clearing site data or closing a private session can erase them. Use **Tải JSON** to keep a backup or move a project to another device. Sample edits reset on reload.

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
