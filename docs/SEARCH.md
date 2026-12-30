# Publishing pages people can find

The homepage, pricing, Template Hub, reading guides, free tools, the seven built-in templates, three editable starter plans and the policy pages have static HTML. Tools use the same data model as a board. Entered text stays in browser memory until the visitor saves or downloads a copy. The AI planner builds a prompt that visitors can choose to copy into another service.

The English and Vietnamese tool directories offer a copy button for each group and a [plain text list](https://www.purrgress.app/tools.txt) in [both languages](https://www.purrgress.app/vi/tools.txt). The cards, lists and structured data share the same catalogue. Only the HTML pages appear in the sitemap.

## Add or edit a page

1. For guides, edit `scripts/guide-content.mjs` or `scripts/search-guides.mjs`. For interactive pages, update `scripts/tool-copy.mjs` and the editor in `web/tools/`. Supply English and Vietnamese titles, short introductions and an example a reader can use.
2. Link to the page from a relevant guide or the tool directory. Keep both language versions linked. Use a stable URL without a query or fragment. Only the built-in examples belong in the public directory. Keep community drafts, personal boards, shared links and account pages out of it.
3. Build both distributions and test them. The hosted discovery tests follow the links from the homepage without JavaScript, check language alternatives and parse the structured data. The static build also needs to work under a repository path.

```sh
npm test
npm run build:web
npm run test:web
npm run build:hosted
npm run test:hosted
```

## Notify search engines after a release

For the operator of the official host only, run `node --experimental-strip-types scripts/indexnow.mjs init` once on the deployment machine before building the hosted files. Keep the local configuration and submission history out of version control. The ownership file is public on that host, separate from all account and billing credentials.

After publishing, run the check before submitting. The script verifies the host key, compares the deployed sitemap with the local one, fetches each canonical page and submits only new or changed URLs. It never submits preview domains or personal routes.

```sh
node --experimental-strip-types scripts/indexnow.mjs check
node --experimental-strip-types scripts/indexnow.mjs submit
```

[Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters/) can read the [production sitemap](https://www.purrgress.app/sitemap.xml). Check their indexing reports and inspect individual URLs after a release. A crawler visit or an [IndexNow acknowledgement](https://www.indexnow.org/documentation) only records an earlier step. Use impressions and clicks in the performance reports to evaluate whether a page reaches its audience.

Public descriptions, examples, software details and authorship should match what visitors can see. Do not invent ratings or reviews. Do not send search engines different copy based on their user agent.
