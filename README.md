<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/bridge.svg">
  <img src="./docs/assets/bridge.gif" width="100%" alt="Purrgress. A train crosses the river at dusk. As it reaches the far bank, the cat smiles and the name changes to Purrfect.">
</picture>

# Purrgress

**Turn a plan into a board you can finish.** Write down the work or bring a plan from an AI chat. Start in your browser for free. Sign in when you want to invite someone.

[Open Purrgress](https://purrgress.app/?lang=en) · [Template Hub](https://purrgress.app/templates?lang=en) · [Product tour](https://purrgress.app/tour?lang=en) · [Practice board](https://purrgress.app/tour?lang=en#roadmap) · [Host your own](./docs/HOSTING.md) · [Open source](https://github.com/iamducnhat/purrgress/tree/main) · [Tiếng Việt](./README.vi.md)

You’ve picked 18 photos for a book. Linh is waiting for two people to agree to have their pictures printed. While you wait, [help Nam choose the paper](https://purrgress.app/tour?lang=en). Once they say yes, you can narrow the selection to 12.

Want to skip to the ending? [Tick the last task](https://purrgress.app/?lang=en&theme=calico-cat&mode=dark&show=finish#demo) and watch the cat.

<picture>
  <source media="(max-width: 540px)" srcset="./docs/assets/phone.jpg">
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/night.jpg">
  <img src="./docs/assets/day.jpg" alt="The Tabby board for Hanoi After 10 PM. Linh is asking for permission to print while Nam tests paper. Two tasks depend on Linh’s work.">
</picture>

## Start a project

Enter a project name and list your tasks, one per line. Choose **Create project**, then check off a task. Purrgress saves your progress in this browser. For a short checklist, choose **Full board** to see the schedule and filters.

## Try the photo book

| What do you want to know? | Try it on the sample board |
| --- | --- |
| How far along are the paper tests? | [Move a slider and tick a box](https://purrgress.app/?lang=en&theme=tabby-cat&mode=light&show=progress#demo) in the same task. |
| Who’s waiting for Linh? | [Follow the dependencies](https://purrgress.app/?lang=en&theme=russian-blue&mode=dark&show=map#demo) from the task about permission to print. |
| What does Nam need for layout? | [Check the inputs and outputs](https://purrgress.app/?lang=en&theme=ginger-cat&mode=light&show=io#demo) for each task. |
| Who has time this week? | [Compare assignments](https://purrgress.app/?lang=en&theme=white-pearl&mode=light&show=workload#demo) with each person’s available hours. |
| Can we send the photos to print? | [Open the first milestone](https://purrgress.app/?lang=en&theme=black-cat&mode=dark&show=milestone#demo) to see what’s missing. |

[Try all six cat themes](https://purrgress.app/tour?lang=en#cats) or [inspect the sample JSON](./contracts/examples/tracking.json). Tabby and Calico can follow your device’s light or dark setting.

## Reuse a workflow

Try the [release checklist](https://purrgress.app/templates?lang=en#template=release-check). Set the device count to 7 and the test slider gets seven steps. You can write the announcement while testing runs. Publishing waits for both branches. [Build a template](./docs/TEMPLATES.md) if you want to reuse the steps, swap in a different app name or share a copy.

[Try adding a workflow to three tasks](https://purrgress.app/?lang=en&show=workflow#demo). Choose the proofreading workflow, enter a page count once and review all three copies. Each task tracks its own progress.

[Open the Gantt chart](https://purrgress.app/?lang=en&show=gantt#demo) to see when the photos go to print and which tasks could hold up the handoff. Dashed bars use estimated dates. Drag a bar to shift the work or drag an edge to adjust one date. On mobile, tap **Edit dates** and pick a task. Check the other tasks and milestones that could be affected before you save.

![The Gantt chart for all 11 tasks, from picking photos to sending copies. Four diamonds mark the weekly handoffs.](./docs/assets/gantt.jpg)

## Bring a plan from a chat

Share the [planning instructions](https://purrgress.app/plan.en.txt) with your AI chat. If it can’t open links, attach the text file or paste its contents. The link contains the instructions and an example. It gives the chat no access to your boards.

1. Describe your project and answer any questions. You can also get the same instructions from **Use an AI plan or JSON file** → **Copy AI prompt**.
2. Drop the JSON file into Purrgress or paste the reply. Check the dates, assignments and dependencies. If the file has errors, **Copy repair instructions** gives you a short list to take back to the same chat.
3. Open **Project preview**. Edit the tasks until the plan looks right, then choose **Create project**.

Choose **Plan dates and assign people** to set the schedule and team. **Plan with AI** turns those details and your goals into a prompt. The browser app needs no API key. Check what you’re sharing before you paste a brief into a chat.

### Connect an MCP client

In **Use an AI plan or JSON file**, copy the MCP address or add `https://www.purrgress.app/mcp` as a Streamable HTTP server. Ask your agent to check the plan and send you a review link. On a board, open **AI & tools**, select tasks and inspect the data before sharing it. In the Hub, choose **Create a template with AI**. Your agent can read what you share and propose changes. You decide whether to apply them. Purrgress keeps encrypted previews and selection codes for two hours. Anyone with the link can open it. [How the handoff works](./docs/REMOTE.md)

## Invite someone to a board

On [purrgress.app](https://purrgress.app/?lang=en), sign in and open a project saved to your account. If you started on this device, use **Copy to account** first. The local copy stays separate.

| What you want to do | Where to go |
| --- | --- |
| Show someone a board | **Share → Link / QR** starts at **View only**. Choose the access level, then create the link. It expires after 48 hours or as soon as one person accepts. Revoke it from the same panel. |
| Let Linh update her tasks | In **Share**, choose **Connections** or **Email**, then **Update assigned tasks**. Pick Linh’s role. She can accept from the bell. The email option delivers an in-app invitation to that account. |
| Add someone for next time | **Account → Connections**. Create your QR code or open **My QR code**. The other person scans it and you accept their request in the bell. Each board still needs its own invitation. |
| Open a QR on the same phone | **Account → Open invite → Choose QR image** reads the image on your device. You can also paste a link. Check the project and permissions before you join. |

<p>
  <img src="./docs/assets/invitation.jpg" width="48%" alt="Share panel with Link / QR, Connections and Email. New links start with view-only access.">
  <img src="./docs/assets/notifications.jpg" width="48%" alt="An’s bell with a contact request from Nam, an invite to be the photographer and a note that Mai joined the photo book.">
</p>

The account menu also shows your display name, plan and usage. You can replace or turn off your personal QR there. Removing a connection leaves access to shared boards in place. To remove someone’s access, open **Share** on that project.

## Choose a language

Use the globe in the top bar to change the interface. The project language sets the default period names and the language of the planning prompt. Switching the interface leaves your tasks and notes alone.

The prompts are also available as text files.

[English](./docs/ai/EXTERNAL-PROMPT.en.txt) · [Tiếng Việt](./docs/ai/EXTERNAL-PROMPT.txt) · [日本語](./docs/ai/EXTERNAL-PROMPT.ja.txt) · [한국어](./docs/ai/EXTERNAL-PROMPT.ko.txt) · [简体中文](./docs/ai/EXTERNAL-PROMPT.zh-Hans.txt) · [Français](./docs/ai/EXTERNAL-PROMPT.fr.txt) · [Español](./docs/ai/EXTERNAL-PROMPT.es.txt) · [Português](./docs/ai/EXTERNAL-PROMPT.pt.txt)

## Keep a copy

[Moving from GitHub Pages?](./docs/HOSTING.md) Export your boards there first, then import the files on the new site. You can opt in to daily counts via **Usage data**. It starts off.

Projects start in your browser. On [purrgress.app](https://purrgress.app/), sign in if you want to open a project on a second device. Choose which boards to copy. A free account holds three active projects and two people, including you. Local boards do not use this allowance.

**Today** shows the tasks due today and any overdue work. Open a task to set a daily or weekly repeat. **Undo** restores a task you just deleted, including its subtasks. Comments on a shared task are deleted permanently. Under **Project details**, you can start a fresh copy on a new date or export a snapshot of deadlines and milestones as an .ics file.

Back up your local boards. Clearing site data or closing a private session can erase them. Use **Export JSON** to keep a backup or move a project to another device. Sample edits reset on reload.

A project file contains your board, including descriptions and names. It leaves out account access, invitations and discussion threads. Treat the file as private.

## Run it locally

The [GitHub Pages edition](https://iamducnhat.github.io/purrgress/?lang=en) runs the same local boards without account services. Use [purrgress.app](https://purrgress.app/) for shared projects, the public Template Hub and remote MCP.

Use Node.js 24 and npm. From the source directory, run

```sh
npm ci --ignore-scripts
npm run build:web
npm run preview:web
```

Open [the local app](http://127.0.0.1:4784/purrgress/). The `out/` directory is the whole browser edition. It needs a static web server and no database.

To host shared boards yourself, use the [Next.js and Supabase guide](./docs/HOSTING.md). The optional local server also lets an [MCP agent](./docs/ai/LOCAL.md) propose a draft for your review. You can keep using JSON on any edition.

## Practice board

Choose a scenario to try on the photo book. Reload the page to reset your changes.

| Topic | Try it |
| --- | --- |
| Planning | [Revise a plan with AI](https://purrgress.app/?lang=en&show=assist#demo) |
| Documents | [Check deadlines against your brief](https://purrgress.app/?lang=en&show=deadline#demo) |
| Workload | [Try a different assignment](https://purrgress.app/?lang=en&show=assign#demo) |

[See the details](https://purrgress.app/tour?lang=en#roadmap) · [Open the practice checklist](https://purrgress.app/tour?lang=en&view=roadmap) · [Suggest a feature](https://github.com/iamducnhat/purrgress/issues/new/choose)

[Project file format](./docs/engineering/IMPORT.md) · [Contributing](./CONTRIBUTING.md) · [Checks](./docs/qa/RESULTS.md) · [Security](./SECURITY.md) · [Release notes](./CHANGELOG.md)

Made by [Nguyen Duc Nhat](https://github.com/iamducnhat). [MITNC-1.0](./LICENSE) · [Artwork, fonts and dependencies](./THIRD_PARTY.md)
