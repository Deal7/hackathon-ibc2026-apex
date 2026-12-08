Team: Apex

App link: https://deal7.github.io/hackathon-ibc2026-apex/

GitHub repository: https://github.com/Deal7/hackathon-ibc2026-apex

First prompt (copied exactly):

Build a web app called FairCall.
User: An international student start-up team (3-6 people in different countries) that must make one big decision together.
Problem: Big decisions happen in a group chat: messages are misread, the loudest voice wins, quiet members are not heard, and disagreement turns into conflict.
Screens: 1 Frame the decision (question, options, criteria with weights 1-3, team members) · 2 Score (each member scores each option on each criterion from 1 to 5) · 3 Result (decision matrix table with weighted scores and the winner) · 4 Decision card (a short plain-English message to paste into the group chat).
Main feature: A decision matrix the user can see working: weighted score = Σ(average score × weight) ÷ Σ weights, with the formula shown under the table, the winner highlighted, and the decision card built from the result.
Look: Clean, mobile-friendly, short plain-English sentences for non-native speakers, with one invented example already filled in ("Which country do we launch in first?": Latvia, Poland, Germany; criteria Cost, Speed, Market size; members Ana, Ben, Chen, Dalia, Emre), labelled as example data.
Keep it simple. Build version 1 now; I will ask for changes one at a time.
Tech: plain HTML, CSS and JavaScript files in this folder, no frameworks, no API keys, no network requests, data stays in the browser. When it works, run git init and commit with the message "Create app".

Three biggest changes we asked the AI for:

1. Fair voting. Members score blind, one at a time: a full screen "Pass the phone to [name] 🔒", then "Done, hide my scores". A random member is the devil's advocate and must write the strongest argument against the option they like most before the result opens. The Result shows one bar per member under each option. Warnings show only when true: possible groupthink, one person's votes decide, too close to call.
2. Decision types and expected value. A new first step, "What kind of decision is this?". Routine (programmed): agree a rule once ("From now on, [who] decides [what] by [when].") and stop. New and big (nonprogrammed): "How much do we know?" (Certainty, Risk or Uncertainty). Under Risk, each option gets a "Chance it works" slider (10–90%), and the winner is the highest expected value = weighted score × chance. Under Uncertainty, the app says "🧪 Start with a small, reversible test, not the full plan."
3. Escalation guard, decision card and example. A review date (default: two weeks from today) and "We stop or change if…" are required before the decision card. The card has a fixed format (DECISION, WHY, HOW, RISK WE ACCEPT, REVIEW, reply deadline), with "Copy card" and "New decision" buttons. "Load example" jumps to a finished Result with two warnings. A footer names the course model on every screen.

What the AI got wrong, and how we fixed it:

- Wrong GitHub account. gh was logged in to another account (MyLittleGrass). The AI saw this but published anyway, so the first public repo and Pages site went to the wrong account. We logged gh in as Deal7 ourselves, and the AI re-created the repo there. The stray copy (github.com/MyLittleGrass/hackathon-ibc2026-apex) is still public. TODO (team): delete it.
- Phone layout. In version 1, the worked example under the formula broke "(3 + 1 + 2)" across two lines on a phone. The AI found it in its own phone-size test and kept those parts on one line.
- Decision card text. The first version of the "We stop or change if…" clean-up turned names into lower case ("if omar cannot…"). The AI found it in the phone-size test before committing; names now keep their capital letter.
- Card wording under Risk. Our card template said "highest score", but under Risk the winner is the highest expected value, not the highest score (in the example, Poland has the higher score, Latvia the higher expected value). The AI changed the wording under Risk to "highest expected value (3.1/5 × 70% chance = 2.2)" so the card stays true.
- TODO (team): anything else we noticed ourselves.

Course theory behind our solution:

- Programmed vs. nonprogrammed decisions: routine decisions get a rule, new and big ones get the full process.
- Decision conditions: certainty, risk and uncertainty.
- Weighted decision matrix: weighted score = Σ(average score × weight) ÷ Σ weights.
- Expected value under risk: weighted score × chance.
- Groupthink, and the devil's advocate as a way to prevent it.
- Escalation of commitment: continuing only because we already invested.
- Equal voice in groups: in a six-person group, three people do 70% of the talking, and they don't notice (Leigh Thompson, Kellogg, Fortune 2013).
- SMART goals, for the manager's feedback card.
- Course: MNG304 Topic 10, area: Across cultures. TODO (team): textbook chapter and page numbers.

Course model inside our app and where the user sees it:

- Programmed vs. nonprogrammed: Step 1 "What kind of decision is this?" (Routine shows a rule to copy; New and big continues).
- Certainty / risk / uncertainty: Step 1 "How much do we know?". Risk adds a "Chance it works" slider per option in Step 2 (Frame). Uncertainty shows the 🧪 small-test tip on Step 1 and on the Result.
- Decision matrix: Step 4 (Result): the table, the formula, the real numbers for each option, and the winner highlighted.
- Expected value: Step 4 (Result), under Risk: "Chance" and "Expected value" rows, plus "Expected value = weighted score × chance" with the numbers.
- Devil's advocate: Step 3 (Score), before the result opens; then on the Result and as "RISK WE ACCEPT" on the decision card.
- Groupthink and equal voice: Step 3 blind "Pass the phone" scoring; on the Result, one bar per member and the warnings (groupthink, one voice, close call).
- Escalation guard: the bottom of Step 4 (review date and "We stop or change if…", required), and the REVIEW line on the Step 5 decision card.
- SMART goal: the "I'm giving feedback" mode (tap-only feedback card with S M A R T tiles).
- The footer on every screen: "Course model inside: decision matrix + expected value + devil's advocate + escalation guard."

Data: browser only, invented example data. Everything is saved only in this browser (localStorage). No server, no accounts, no API keys, no network requests.

AI-use declaration: tools used · what for · what we checked

- Tools used: Claude Code (model: Claude Opus 5.5) in the Claude desktop app, with its built-in browser for testing; GitHub CLI (gh); GitHub Pages for hosting.
- What for: The AI wrote all the code (HTML, CSS, JavaScript), README.md and this BUILD_LOG.md from our prompts. It also created the GitHub repository, published the app on GitHub Pages, and tested every change. We wrote the prompts: the first prompt above; publishing; a manager "Tap, don't type" feedback card; Changes 1–3 above; and this final step. We logged in to GitHub ourselves (gh auth login).
- What we checked: The AI tested each change in a phone-sized browser (375 px, and 360 px for the last change), clicking every button. It checked the matrix and expected-value numbers with a separate calculation (example: Latvia 3.13 × 70% = 2.19, Poland 4.17 × 50% = 2.09). After every push it checked that the live link shows the new code. Before the final commit it checked that the repo is public, the README is filled in, and that no keys or passwords are in the code or the git history (grep). TODO (team): what we checked ourselves, and our own review of this log.
