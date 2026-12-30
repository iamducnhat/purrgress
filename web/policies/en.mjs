const messages = {
  home: 'Projects',
  nav: 'Policies and help',
  language: 'Tiếng Việt',
  updated: 'Effective December 28, 2026',
  contents: 'On this page',
  top: 'Back to top',
  print: 'Print or save',
  operator: 'Nguyen Duc Nhat · Vietnam',
  terms: {
    title: 'Terms of use',
    intro:
      'You can plan a project on this device without an account. These terms cover the service at purrgress.app, including accounts, the Template Hub and shared reports.',
    sections: [
      [
        'Who runs Purrgress',
        'Nguyen Duc Nhat runs Purrgress from Vietnam. Use [Help](/help) for a question, complaint or request about your account. The [privacy notice](/privacy) explains how information moves when you use each feature. The [source license](/LICENSE.txt) governs copies of the code you download or host yourself.',
      ],
      [
        'Your account and your device',
        'Only create an account if you can accept these terms where you live. If you are under 16 or need a parent or guardian’s permission, ask them to review the service with you and get their permission first. A teacher or teammate cannot give us permission on someone else’s behalf just by adding a name to a project.',
        'Keep your login, device and invitations private. Sign out on shared devices. Local projects can remain visible after you sign out. Export a backup before clearing this browser or changing devices.',
      ],
      [
        'Your work and shared copies',
        'Your content stays yours. You give Purrgress permission to store, format, back up and show it as needed to run the features you choose. Only upload or share work you have the right to use. Obtain permission before identifying anyone or sharing their proof, even in a class project.',
        'When you offer a template or translation, you allow the people who can access it to copy and adapt it for their projects. The author decides which translations appear. You can take a publication down, but you cannot recall copies someone has already made. Keep names, private notes and secrets out of reusable examples.',
      ],
      [
        'Roles, proof and reports',
        'The owner controls invitations, roles, evidence requirements and report links. A report is a dated copy. Anyone with the link can read it until it expires, pauses or is revoked. Review it before sharing. A hidden task name can still be inferred from dates or team context.',
        'Each confirmation is a teammate’s account of an update. The strength indicator counts independent confirmations. It cannot measure effort, identify every contributor or determine a grade. Ask teammates about missing work and contested entries. A reviewer can raise a concern. Report misuse through [Help](/help?topic=report).',
      ],
      [
        'AI and connected tools',
        'Check suggested changes and masks before applying them. Suggestions can miss names or misread a plan. Your external assistant has its own data rules. Never send it credentials, private student records or work you cannot disclose. You choose whether to send selected task titles to Nace for screening.',
      ],
      [
        'Fair use',
        'Do not impersonate people, fabricate confirmations, harass others, publish private data without permission, interfere with the service or try to access anyone else’s work. Follow your school’s rules on attribution and AI use. Tell us about a suspected vulnerability through [private reporting](/security).',
      ],
      [
        'Plans and payments',
        'Check the checkout for the price, taxes, renewal date and seller before paying. Sandbox purchases use test data only. See [billing, cancellation and refunds](/refunds) for plan details and how to ask for help. A purchase requires authority to pay.',
      ],
      [
        'Changes, access and disputes',
        'We may restrict access to stop abuse, meet a legal obligation or protect someone’s data. Where safe, we will explain the reason and allow you to challenge it through Help. You can stop using Purrgress, cancel a subscription separately and request account deletion. Download any work you want to keep first.',
        'Outages and mistakes can happen. Keep a separate copy of important files. We will publish material changes with an effective date and request a new choice where required. If you have a complaint, send it through Help. You keep your rights under applicable law, including the right to contact a consumer or data protection authority or a competent court.',
      ],
    ],
  },
  privacy: {
    updated: 'Updated December 30, 2026',
    title: 'Privacy notice',
    intro:
      'Signing in leaves browser projects on this device. You choose which ones to copy, move or share.',
    sections: [
      [
        'Who handles your information',
        'Nguyen Duc Nhat in Vietnam operates Purrgress. Use [Help](/help?topic=data) to contact the operator privately. This notice covers purrgress.app. A school, team or self-hosting operator may make its own decisions about the work it asks you to share.',
      ],
      [
        'In this browser',
        'The app uses local storage for browser projects, drafts, preferences, sign-in sessions and your usage choice. Anyone with this browser profile may see local work. Clearing site data can remove it. Export a JSON copy first. A downloaded file can include names, notes and links.',
        'On a shared computer, you can open a temporary tab when creating a project or signing in. It starts without your browser projects. Reloading, closing the tab or ending the session clears copies saved only in that tab. Export a JSON file first to keep a copy. The previous tab stays open. Browser history, downloads, account data and copies you shared can remain.',
        'Recent keeps up to eight shortcuts per project in this browser. It saves the IDs of items you opened, not what you typed. You can clear the list in Find an action. When signed in, you can sync starred actions and, for account projects, starred tasks. Stars are private to you.',
        'Opening a page still makes a network request. Cloudflare serves the app and processes connection information such as your IP address to deliver pages and limit abuse. We do not use advertising trackers.',
      ],
      [
        'When you sign in',
        'Supabase handles email login, sessions, account identifiers, display names, passkey records and preferences. Resend delivers account emails. A passkey lets your device prove it is yours without sending us your fingerprint or face. We use account records to provide the service, protect access, record the terms offered at registration and meet legal duties.',
        'Saving to your account sends the plan and progress to Supabase. Moving can include recent history. Copying creates a separate project. The original stays in this browser until you remove it. Account projects stay available until removed under a deletion request or a retention obligation. Archiving a project keeps it.',
      ],
      [
        'What other people can see',
        'Members can see project details, assignments, changes, messages and proof according to their role. A paired role links a project name to an account. Updates can show both the editor and the assignee. Reviews can record a teammate’s confirmation or question. People who have a connection code can see its display name.',
        'A masked report can still identify someone. A reader who knows the team may recognize a member from the dates, workload and sequence of updates. Check the preview before creating a link.',
        'A published template, author name, reviews, translations and credits may be public. Readers can keep copies. A report link opens the fields shown in its preview. A link expires after the period you select, up to 90 days. Revoking it removes the hosted report. Expired snapshots are cleared during routine use. A viewer may have saved an earlier copy.',
      ],
      [
        'Optional AI and MCP',
        'An external AI service sees whatever you paste or upload there. The remote MCP service sees the data your tool sends for validation, revisions and proposals. Draft links include a private key. Encrypted remote drafts expire after two hours. A file imported directly into a browser project needs no AI service.',
        'Keyword search runs on your device. AI suggestions in Find an action start off. When you turn them on, Purrgress sends what you type to Nace AI after a short pause, even before you press Enter. The service uses Drex to rank a fixed list of actions. We do not attach your board or your account details to that request. Avoid typing private information. Turn suggestions off in the same window to stop future requests. Your choice syncs with your account.',
        'Supabase checks your plan, your choice and, for Team members, access to the current project. It keeps the latest request counts and time windows per account to limit usage, without storing your search text. Limits are 20 requests per minute and 240 per UTC day per person. A shared daily limit also applies. Keyword search remains available.',
        'If you ask for masking suggestions, only the eligible titles you select and the categories you request go to Nace AI. A title can contain personal information. Do not select sensitive titles. You can hide titles yourself and skip AI. [Nace’s privacy policy](https://www.nace.ai/policies/privacy-policy) explains its processing.',
      ],
      [
        'Usage counts and payments',
        'Optional usage counts start off. Turn them on or off under Usage data. Global Privacy Control and Do Not Track switch them off. With your permission we count actions such as looking for a command, inviting someone, publishing a full or masked report, reaching a limit and choosing a plan. Only the event name and a fixed label go to the counter. We exclude search terms, project text, account IDs, links and payment details. Separate service counts record the tool and outcome to check reliability. Anonymous totals may remain after you opt out.',
        'If you start checkout, Polar handles payment details. We use the account reference, purchase, status and selected plan to grant access, process refunds and keep required records. Card details go to the payment provider. We count checkouts, subscriptions, paid orders and refunds separately from optional usage data.',
      ],
      [
        'Vendors, timing and safeguards',
        'Cloudflare, Supabase, Resend and, when used, Nace and Polar can process data outside your country, including in the United States. Local rules may differ. Read the provider notices for [Cloudflare](https://www.cloudflare.com/privacypolicy/), [Supabase](https://supabase.com/privacy), [Resend](https://resend.com/legal/privacy-policy) and [Polar](https://polar.sh/legal/privacy-policy).',
        'We use HTTPS, role checks, limited report links and access controls. Hosted project data is readable by the service to provide these features. Keep highly sensitive records out. Backups, abuse investigations and records required for tax or legal purposes may outlast removal from the app.',
      ],
      [
        'Your choices and requests',
        'You can edit your profile, export a project, revoke links, withdraw optional consent and ask for access, correction, restriction, transfer, objection or deletion. Send a [private request](/help?topic=data) and save its lookup code. We may need to verify your identity before acting. A request does not automatically delete an account. Removing your account may affect access to shared work and will not erase other people’s copies.',
        'Help stores the topic, message, language, timestamps, reply and a hash of the lookup code. You choose whether to attach your verified account ID. The code expires in 30 days. We remove expired tickets the next time the inbox is used. Anyone with the code can see the reply. Never send a password, a login code or identity documents.',
        'A parent or guardian can contact us about a child’s data. If someone shared your work without permission, include a public reference or the date, without forwarding a private link. You may also complain to a competent authority. We will date significant changes and ask again when required.',
      ],
    ],
  },
  security: {
    title: 'Security',
    intro:
      'If you think someone can see work they should not see, revoke the link or invitation first. Then tell us privately.',
    sections: [
      [
        'Report a security issue',
        'Use [GitHub private reporting](https://github.com/iamducnhat/purrgress/security/advisories/new) or [Help](/help?topic=report). Include the affected feature, the time and what you expected to happen. Reproduce only with your own test data. Leave out private URLs, screenshots of other people’s projects, login codes, API keys and passkeys.',
        'If you find someone else’s data, stop there. Please do not copy it or post it in a public issue.',
      ],
      [
        'Protect your account',
        'Use a passkey or a unique password. Keep recovery access to your email. Remove a passkey you no longer control. Check project roles, pending invitations and connections. Disable an exposed connection code. Sign out on shared devices and remember to remove local copies you no longer need.',
      ],
      [
        'Before sending a link',
        'A project invite gives access to the first eligible person who accepts it. Use a named invitation for a specific recipient. A report link lets anyone holding it read your preview. A handoff to an AI tool may contain project data. Share the smallest useful amount and set a short expiry.',
      ],
      [
        'What the service protects',
        'The service checks project roles and validates structured changes on the server. Reports use separate links and a limited read path. A report cannot edit the project. Suggestions and teammate reviews can be wrong. Read [how we handle data](/privacy) before sharing anything sensitive.',
      ],
    ],
  },
  refunds: {
    title: 'Billing and refunds',
    intro:
      'You can use browser projects for free. A screen marked Polar Sandbox is a test and does not take real payments.',
    sections: [
      [
        'What you are buying',
        'Pro costs USD 4 per month and Team costs USD 10 per month. Subscriptions renew monthly until you cancel. Full and masked reports are free. You can keep one report link active per project on Free, or up to ten on Pro and Team. Check the final price, taxes and renewal date on Polar before paying.',
      ],
      [
        'Before renewal',
        'Manage an active subscription from your account or the link in your Polar receipt. Cancel before the next renewal to stop the next charge. The portal shows when access ends. Deleting a project or closing a browser does not cancel a subscription.',
      ],
      [
        'Ask for a refund',
        'If a charge looks wrong, was duplicated or did not unlock what you bought, open [billing help](/help?topic=billing) or contact the seller on the receipt. Include the order reference, date and what happened. Keep card numbers and passwords out. A request is reviewed under the [Polar buyer terms](https://polar.sh/legal/checkout-buyer-terms) and applicable consumer law.',
        'When paid access ends, you keep your projects and current permissions. Existing report links keep their expiry dates. Revoke extra links or let them expire before refreshing a report under the Free limit. An approved refund may end paid access early. Nothing here limits a statutory right to cancel, withdraw, obtain a remedy or dispute a charge.',
      ],
    ],
  },
  help: {
    title: 'Get help',
    intro: 'Send a private request or use your lookup code to read a reply.',
  },
}

export default messages
