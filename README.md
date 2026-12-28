<p align="center">
  <a href="https://aijacob.github.io/sneakyedit/"><img src="docs/social.png" width="860" alt="They said nothing else changed. The contract you sent says the Client shall pay within 30 days. The one that came back says 60 days, and the edit is not marked."></a>
</p>

<h1 align="center">sneakyedit: compare two contracts, find the changes nobody marked</h1>

<p align="center">
  <a href="https://github.com/aijacob/sneakyedit/actions/workflows/ci.yml"><img src="https://github.com/aijacob/sneakyedit/actions/workflows/ci.yml/badge.svg?branch=main" alt="Test status"></a>
  <a href="https://www.npmjs.com/package/sneakyedit"><img src="https://img.shields.io/npm/v/sneakyedit?color=2b2f83" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache_2.0-2b2f83" alt="Apache 2.0 licence"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/runtime_dependencies-0-2b2f83" alt="No runtime dependencies"></a>
  <a href="https://github.com/aijacob/sneakyedit/stargazers"><img src="https://img.shields.io/github/stars/aijacob/sneakyedit?color=2b2f83" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="https://aijacob.github.io/sneakyedit/"><b>Open the web app</b></a> &nbsp;|&nbsp;
  <a href="https://aijacob.github.io/sneakyedit/#game"><b>Play spot the edit</b></a> &nbsp;|&nbsp;
  <a href="#what-it-catches">What it catches</a> &nbsp;|&nbsp;
  <a href="#compare-contracts-from-the-command-line">Command line</a> &nbsp;|&nbsp;
  <a href="#questions">Questions</a>
</p>

**sneakyedit is a free, open source tool that compares two versions of a contract and shows what changed.** It reads Word (.docx), PDF, OpenDocument and text files. It tells you which edits were marked as tracked changes and which weren't, and says in plain words what an edit does. Your files stay on your device.

You send a contract. It comes back with three polite tracked changes and a note saying that's all. But payment went from 30 days to 60, "shall" became "may", and nobody marked those. sneakyedit finds them and writes the message asking why.

![Two versions of a website contract are compared. sneakyedit reports 8 changes, 5 of them not marked, and explains each one next to the old and new wording.](assets/demo.gif)

## Try it

**In your browser:** [aijacob.github.io/sneakyedit](https://aijacob.github.io/sneakyedit/). Add your two files, or start with a sample contract. The page is one HTML file whose own security policy blocks every network request. Save it and it works without internet.

**In a terminal**, with Node 20.12 or newer:

```bash
npx sneakyedit sent.docx returned.docx
```

```text
8 changes. 5 aren't marked.

Could change the deal

  The payment time went from 30 days to 60 days   not marked
  Clause 2.2, Payment
    2.2 The Client shall pay each invoice within [-thirty-] {+sixty+} ([-30-]{+60+}) days of
    receiving it.
  That is twice as long.

  "shall" became "may"   not marked
  Clause 3.1, Ownership
    3.1 When the price has been paid in full, the Supplier [-shall-] {+may+} transfer all rights in
    the website to the Client.
  It was a duty. Now it's a choice.
```

## What it catches

| Edit | What you're told |
| --- | --- |
| Edits made with tracking switched off | "Not marked", next to the ones that were marked and who marked them |
| Money, percentages, periods, dates | "The liability limit went from AED 250,000 to AED 25,000. That is 90% lower." |
| Words and figures that disagree | "The words say 30, the figure says 60." |
| Yes, no, must, may | "'shall' became 'may'. It was a duty. Now it's a choice." |
| Who it applies to | "This covered both sides. Now it only covers the Client." |
| Bank account, IBAN or email address | A warning to call them before you pay |
| Added, removed and moved clauses | Named by clause and topic, including a clause that was moved and edited at once |
| "See clause 7.2" when 7.2 is now something else | What it used to point to, and what it points to now |
| Hidden text, white text, lookalike letters | The text itself, and which alphabet the letters come from |
| A fake tracked change, where the "old" text isn't what you sent | Reported as not marked |

Curly quotes, spacing, line breaks, fonts, page numbers and automatic clause numbers don't count as changes. That is why it can compare a Word file with the PDF that came back.

## Could you have caught them?

Five things are different on the pink copy. [Play it](https://aijacob.github.io/sneakyedit/#game) and share your time.

<a href="https://aijacob.github.io/sneakyedit/#game"><img src="assets/game.png" width="760" alt="A game with two copies of a studio hire contract side by side. Three of the five edits on the pink copy have been found and highlighted."></a>

## Compare contracts from the command line

Install it with `npm install -g sneakyedit`, or put `npx` in front of each command.

```bash
sneakyedit sent.docx returned.pdf              # the full list
sneakyedit sent.docx returned.docx --reply     # and a message to send back
sneakyedit --since HEAD~1 terms.md             # what changed in a file since a commit
```

| Option | What it does |
| --- | --- |
| `--only-unmarked` | Leave out edits that are marked |
| `--reply` | Also write a message to the other side |
| `--markdown <file>` | Save the report as Markdown |
| `--json` | Output for scripts |
| `--fail-on <level>` | Exit with 1 at `big` (default), `read` or `small`. `never` turns it off |

It exits with 0 when nothing reaches that level, 1 when something does, and 2 when the files can't be compared. It reads `.docx`, `.pdf`, `.odt`, `.txt` and `.md`, in any mix.

<details>
<summary>Use it from JavaScript</summary>

```bash
npm install sneakyedit
```

```js
import { readFileSync } from 'node:fs';
import { compare, reply } from 'sneakyedit';

const report = compare(new Uint8Array(readFileSync('sent.docx')), new Uint8Array(readFileSync('returned.pdf')));
report.headline;            // "6 changes."
report.changes[0].title;    // "The payment time went from 30 days to 60 days"
report.changes[0].silent;   // true: not marked, false: marked, null: the format can't show it
reply(report);              // a message you can send
```

</details>

There is also an [agent skill](skills/sneakyedit/SKILL.md), so a coding agent can check a contract before you sign it.

## How well it works

I planted 596 random edits in five real contracts, from a lost "not" to a removed clause, and compared each one as a Word file and as a PDF. All 1,192 checks found the edit. I also compared the same contracts, unchanged, across Word, PDF, OpenDocument and Markdown. None of the 30 comparisons reported a change that wasn't there.

You can repeat it with [`scripts/stress`](scripts/stress/plant.py). Those PDFs were all made by LibreOffice. PDFs from other programs can be messier, so open an issue if one gives you a false alarm.

## What it can't do

- **Read a scan.** If the PDF is a picture of a page, it says so instead of calling the file unchanged.
- **Compare pictures or layout.** In Word files it tells you that a picture was replaced, but not what's in it.
- **Explain every language.** It finds edits in any language. The explanations understand English, plus numbers, periods and "not" in Arabic and some others.
- **Tell what is marked in a PDF.** PDFs have no tracked changes, so you see all edits together.
- **Give legal advice.** It points at edits. A lawyer tells you what to do about them.

## Questions

### How do I compare two versions of a contract for free?

Open the [web app](https://aijacob.github.io/sneakyedit/), add the version you sent and the version that came back, and read the list. It works with Word, PDF, OpenDocument, text and Markdown files. There is no account and no limit on how many you compare.

### How can I tell if someone changed a contract without tracking it?

Compare the returned file with the one you sent, not with its own tracked changes. sneakyedit does that word by word, then labels each edit as marked or not marked. This works when the returned file is a Word or OpenDocument file.

### Can I compare a Word document with a PDF?

Yes. You can mix formats, so the Word file you sent can be compared with the PDF that came back. A PDF can't show which edits were tracked, so you see all of them. A scanned PDF needs text recognition first.

### Is it safe for confidential contracts?

Your files are read inside your browser and never uploaded. The page's own security rules block every network request, and you can save it and use it with your internet off.

### How is this different from Compare in Microsoft Word?

[Word's Compare](https://support.microsoft.com/en-US/Word/compare-document-differences-using-the-legal-blackline-option) accepts any tracked changes first, then shows all the differences together. sneakyedit keeps them apart, so you can see which edits the other side didn't mark. It also says in plain words what an edit does.

### Does it use AI?

No. It compares the words and explains the common edits with fixed rules, so the same two files always give the same answer.

### What can I compare besides contracts?

Anything made of text: leases, NDAs, job offers, quotes, terms of service, privacy policies and statements of work.

## Contributing

Found an edit it missed or explained badly? Open an issue with the two sentences, before and after. That's all it takes to add a test.

```bash
npm test                      # no installs needed
npm ci && npm run build       # rebuilds docs/index.html
```

## Licence

[Apache 2.0](LICENSE), by [Athul Iyju Jacob](https://athuliyjujacob.com). The PDF and Word readers come from [spillcheck](https://github.com/aijacob/spillcheck), which finds hidden data in files before you send them. Archivo and Courier Prime are under the [SIL Open Font License](web/fonts).

**Using sneakyedit in your own project?** If you share it or something built on it, keep the [NOTICE](https://github.com/aijacob/sneakyedit/blob/main/NOTICE) file with it, as the licence asks. A visible credit is optional and always welcome:

```md
[![Made with sneakyedit](https://img.shields.io/badge/made_with-sneakyedit-2b2f83)](https://github.com/aijacob/sneakyedit)
```
