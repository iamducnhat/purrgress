# Reporting a security issue

Please [report vulnerabilities privately on GitHub](https://github.com/iamducnhat/purrgress/security/advisories/new). For privacy requests or if you cannot use GitHub, [open a private support request](https://www.purrgress.app/help?topic=data) and keep its 30-day lookup code. Do not include access tokens, report links, real student data or screenshots of other people's work. Only use synthetic data from accounts you control. See the [security guide](https://www.purrgress.app/security).

A version or commit, browser, deployment type, expected behavior and a small example using invented data are enough. Do not send credentials, real project files, invitation codes or MCP review links.

## What to protect

A board on the browser edition lives in the storage for its web origin. Other people using that browser profile may see it. Use a separate origin for confidential projects. Clearing site data, changing browsers or losing the device can leave you without a copy. Keep JSON backups in a place you trust.

A JSON export contains the project, including names and task descriptions. Check the text before sharing a prompt or asking an AI tool to work on the file. A person who receives a local MCP review link may be able to open that draft on the same machine.

On purrgress.app the remote service sees the plan when your agent validates it or proposes a draft. The Worker encrypts proposals before storage. A review link includes the key and remains usable for two hours, including by anyone you forward it to. Keep sensitive plans local by using the static build and importing JSON directly. The optional daily usage counts exclude plan data. [Remote service and privacy](docs/REMOTE.md)

A **Link / QR** invitation is a one-use project credential. The first verified account to accept it gets the access level the owner chose, even if the link was forwarded. Unused invitations expire in 48 hours. The owner can revoke a pending invite or remove a member in **Share**. For a named recipient, use **Connections** or **Email**.

A personal connection code lets someone see your display name and send a request. You can replace or disable it in **Account → Connections**. Existing project memberships are independent of your contacts. Screenshots of a QR code can be scanned, so leave them out of public issue reports.

Operators can read the [hosting guide](docs/HOSTING.md) for account setup and the separation between browser and server keys.

## Proof and report links

A report URL grants read access to a snapshot. Keep the fragment private, and revoke the link if it leaks. Before including proof, check who can open the linked document. Hiding names leaves any names written into the text of a full report intact. [How masking, questions and revocation work](docs/REPORTS.md)

For a deployment, keep the Worker credentials, payment proofs, support binding and database administrator access outside client bundles. [Hosted setup](docs/REMOTE.md) explains the separate gates. A local or GitHub Pages installation has no report publisher. The demo uses invented contributors.

The hosted vulnerability contact is also published at [security.txt](https://www.purrgress.app/.well-known/security.txt). If you discover private data that you did not expect to see, stop there and send the smallest description needed to locate the problem.
