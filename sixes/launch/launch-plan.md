# Scout Smash: Launch Plan (draft v0.2, 2026-10-15)

*v0.2: the publisher/developer account changes from u/magicmarkets to **Nelson's personal account u/0xmagicmaker**. Policy risk reassessed (§0.1), account requirements added (§0.2), disclosure copy, mod roles, FAQ and risks updated.*

*A free, skill-based, top-down physics cricket batting game on Reddit (Devvit Web). It stars Scout, MagicMarkets' orange rabbit, and is published and developed under **u/0xmagicmaker** (Nelson McKey's personal Reddit account). Nelson works at MagicMarkets. Companion doc: `reddit-policy-note.md`.*

> **Status: plan only.** Nothing here has been posted, sent, or set up. All copy is draft. Subreddit rules were checked on 2026-10-15 (see §3.0 for how) and **must be re-read on the live sidebar before each post.**

---

## 0. Principles and hard gates

1. **Policy gate first.** Do not run a public launch, recruit moderators, or seed outside our own subreddit until Reddit (a) approves the app in App Review and (b) answers the publisher/affiliation questions in `reddit-policy-note.md` in writing. The Devvit Rules say "any exceptions … must be approved in writing by Reddit."
2. **It's a cricket game, not an ad.** No money, odds, prices, markets, bets, USDT, deposits, referral codes, or links to magicmarkets.com, in the app or in any post, comment, sidebar, wiki, or flair. Branding is limited to Scout plus a text credit ("made by MagicMarkets") on the splash/about screen. Don't put the MagicMarkets logo files from `art/refs/` in the game UI or in subreddit banners. Use Scout art instead.
3. **No real-match predictions.** No "predict today's score", "who wins", or prediction polls about real fixtures, anywhere, ever. Even without money, those posts look like betting funnels.
4. **Transparent affiliation.** Reddit's self-promotion guide says "You should not hide your affiliation… never, ever buy votes or ask for votes." Every off-sub post and the app description say that u/0xmagicmaker is Nelson, who works at MagicMarkets, and that Scout is MagicMarkets' mascot, used with permission. Launching from a personal account **does not remove** the duty to disclose. No undisclosed employee accounts, no vote requests, no paid promotion.
5. **Devvit user-action rules.** Score sharing posts as the user, only after an explicit button press, as a reply to the sticky comment. Sharing is never required for progress. (Devvit Rules, "User action requirements".)
6. **Launch on a holiday-free week.** The Devvit launch guide warns that "our team pauses all app reviews during certain holiday periods". The design's ~12-week MVP lands App Review around **early to mid January 2027**, so check r/Devvit and Discord for the pause dates before submitting.

### 0.1 Policy risk reassessed for a personal publisher account (honest view)
**Bottom line: moving to u/0xmagicmaker lowers the *optics* risk a bit, but barely changes the *policy* risk. If the affiliation isn't disclosed, it adds a new risk: looking deceptive.**

- **What changes for the better:** the publisher, top mod, and poster is an individual developer, not a betting operator's corporate account. Posts read as "a developer who works at MagicMarkets", not "a betting brand posting in r/Cricket". Seed posts may draw less instant hostility.
- **What does not change:** the game still stars MagicMarkets' mascot and carries a "made by MagicMarkets" credit. Reddit's restricted-apps rule is about whether an app "promotes or facilitates" regulated products. A recognisable brand mascot from a licensed USDT sports-trading exchange can be read as brand promotion whoever the account is. The core question for Reddit is the same, so the policy note is still required.
- **What gets worse if handled badly:**
  - The Devvit Rules require developers to "provide accurate information about your relationship with… any other person or entity… (for example, by including them in your app description)". Reddit's self-promotion guide says "You should not hide your affiliation." A personal account with an undisclosed company mascot could look like *laundering* brand promotion, which is worse than a corporate account doing it openly.
  - The handle **"0xmagicmaker"** has a crypto-style "0x" prefix and sits close to "MagicMarkets". Reviewers and cricket communities may read it as crypto- or brand-linked. That's fine **if** it's disclosed up front, but it doesn't help with "this is not a crypto thing". Consider this before launch. The handle can't be changed, but a separate dev account could be used. This plan assumes u/0xmagicmaker as instructed.
- **New IP and ownership questions:**
  - Scout is MagicMarkets IP. The Devvit Rules say "Don't use third-party IP w/o permission" and "You may not use external logos or trademarks in your app without express written permission." Nelson needs a **written licence or permission from MagicMarkets** to use Scout and the credit in an app he publishes personally. Keep it on file, because Reddit may ask.
  - Decide internally who owns the game and receives any **Reddit Developer Funds** payouts (the feature guide notes games "can expedite their qualification for Reddit Developer Funds"), and whether the account is personal or acting for the employer. Get MagicMarkets compliance/legal sign-off that a staff member publishing a Scout game doesn't count as company marketing under its licence conditions.
- **Disclosure standard (applies everywhere):** app description and README, r/ScoutSmash sidebar and wiki, u/0xmagicmaker profile bio, every off-sub post, every mod modmail. Wording: *"I'm Nelson. I work at MagicMarkets, a licensed sports-trading exchange, and Scout is their mascot (used with permission). The game has no betting, money, odds, crypto, or links off Reddit."* Don't name products or link.
- **Safeguards unchanged:** everything in §0 still applies in full.
- **Revised overall rating:** Reddit policy risk **Medium-High** (unchanged). Community-perception risk **High → Medium-High** if disclosed, **High (plus deception risk)** if not.

### 0.2 Account requirements for u/0xmagicmaker (checked 2026-10-15)
| Need | Requirement found | Source | Action |
|---|---|---|---|
| Devvit developer account | Developer accounts "can only be tied to Reddit accounts with **verified emails**" (used for app-review communications). No age or karma minimum is stated in the quickstart. | [r/Devvit admin post](https://www.reddit.com/r/Devvit/comments/1ec2aw5/reddit_developer_accounts/); [Quickstart](https://developers.reddit.com/docs/quickstart) | Verify the email on u/0xmagicmaker. Log in to developers.reddit.com with it. Moving an existing app between accounts isn't covered in the docs, so start the project under u/0xmagicmaker. |
| Publishing / App Review | Required `README.md`, then `npx devvit publish`. "All apps must be reviewed before they can be installed on subreddits > 200 members." Approval email goes to the account's email. Reddit may contact the developer "via Modmail or Reddit chat". | [Launch guide](https://developers.reddit.com/docs/guides/launch/launch-guide); Quickstart | r/ScoutSmash must stay ≤200 members until approved. Watch u/0xmagicmaker chat and modmail during review. |
| Installing the app | A moderator needs **full ("Everything") permissions** to install (stated for allowlisted installs; standard for app installs). | Launch guide | u/0xmagicmaker is top mod with Everything. |
| Creating r/ScoutSmash | Reddit publishes **no fixed threshold**. The Help Center refers to a "certain age" and "certain amount" of karma, and brand-new or low-karma accounts get blocked. Older community answers cite ~30 days and some karma. | [Reddit Help: before creating a community](https://support.reddithelp.com/hc/en-us/articles/15484184612116-Things-to-know-before-creating-a-community); [r/help 2018](https://www.reddit.com/r/help/comments/8mqyxf/what_is_minimum_account_age_for_creating_subreddit/); secondary: [Soar blog](https://www.soar.sh/blog/karma-to-create-subreddit-2026) | If u/0xmagicmaker is new, build normal participation now. Create the sub as early as possible (week 10–11). |
| Moderating | No account minimum to be added as a mod. Mods must follow the Moderator Code of Conduct. Reported limit (Aug 2025): a user may mod up to 5 communities with >100k weekly visitors. Not relevant at launch. | Help Center; [r/modhelp thread](https://www.reddit.com/r/modhelp/comments/1rpjux3/i_am_not_able_to_create_a_new_communitysubreddit/) | Turn on 2FA (Reddit requires it for r/redditrequest, and it's good practice). |
| Benchmark for a "trusted" account | r/redditrequest requires: ≥90 days old, ≥100 post and ≥100 comment karma, verified email, 2FA, no recent suspensions. This isn't required to create or mod, but it's a useful bar. | [Reddit Help: r/redditrequest criteria](https://support.reddithelp.com/hc/en-us/articles/29184583611284-r-redditrequest-criteria) | Aim for this before L-day where possible. |
| Seeding gates (from §3.1) | IndieGaming: ≥1 week old with history · IndieDev: ≥7 days and 20 comment karma · WebGames: ≥7 days and 10 comment karma · Field Lab winners ≥7 days. | §3.1 sources | Check u/0xmagicmaker's age and karma at L-14. |

*Couldn't verify (Reddit blocked direct fetches from our environment): exact current subreddit-creation thresholds, and whether apps can be moved between developer accounts. Ask in the policy note if needed.*

---

## 1. Timeline overview (relative to L-day = public launch Monday)

| When | What |
|---|---|
| Design wk 11 | Private playtest subreddit for tuning (per design §23). Create r/ScoutSmash as **private**, then set up rules, flair, automod, and wiki. |
| Design wk 11 | Send the policy note (§ companion doc) to r/Devvit modmail. Wait for a written answer. |
| Design wk 12 | Add README.md, run `npx devvit publish`, and wait for App Review (~1 week per Devvit Rules, possibly longer for "policy ambiguity"). |
| L-14 → L-1 | u/0xmagicmaker builds genuine history (profile bio with disclosure set first) in target subs: comments only, no links. Needed for the account-age and karma gates in §3. |
| L-7 | Modmail the moderators of r/Cricket, r/CricketGames, and r/IndianCricket (if pursued) asking permission. Template in §3.3. |
| L-3 | Make r/ScoutSmash public. Post the welcome and pinned "How to play" posts. Invite playtesters. |
| **L-day (Mon)** | First ranked Daily (#1) goes live at 00:00 UTC = **08:00 HKT**. Monday's theme is Nets-easy, a gentle start. |
| L+0 → L+6 | Week-1 calendar (§4). |
| L+6 (Sun) | Field Lab #1 entries close. The winning field runs the following Sunday. |
| L+7 → L+28 | Weekly cadence (§5). Week-4 retrospective. |

---

## 2. r/ScoutSmash subreddit setup

### 2.1 Basics
- **Name:** r/ScoutSmash. Check availability right before creation.
- **Type:** private during playtest, then public at L-3. Not NSFW. Topic: Gaming → Sports games.
- **Community description** (Reddit caps this at ~500 chars):
  > The home of Scout Smash, a free top-down physics cricket batting game you play right here on Reddit. One ranked innings a day, same deliveries for everyone. Read the bowler, thread the gaps, top the board. No money, no odds, no ads, just cricket. By u/0xmagicmaker; Scout © MagicMarkets.
- **Banner/icon:** Scout art only (orange rabbit, cap, oversized bat, mower-stripe outfield). No exchange branding.

### 2.2 Rules (displayed list)
1. **Be a good sport.** Banter about cricket, not about people. No harassment, slurs, or nationality and team-based hate. Remember the human.
2. **Keep it about Scout Smash and cricket-as-a-game.** Off-topic posts may be removed. Real-match chat is fine in the daily thread's comments, but no prediction threads.
3. **No gambling, betting, tipping, fantasy, or crypto content.** No odds, tips, "sure wins", fantasy-league promos, betting or crypto links, referral codes, or Telegram/WhatsApp "tipster" groups. This applies to everyone, including us. Instant removal, and bans for spam.
4. **No spam or self-promotion.** No links to other games, servers, or channels without mod approval. Don't ask for upvotes.
5. **Share scores in the sticky.** Post your emoji result as a reply to the pinned score comment on each Daily, not as a new post. (Required by Devvit rules for score comments.)
6. **No cheating or exploits.** Report exploits via the Bug flair or modmail. Don't publish them. Modified clients or replayed logs fail server verification and are unranked. Deliberate abuse means a ban from leaderboards.
7. **Use flair.** Pick the right post flair (§2.3).
8. **Spoilers for today's Daily.** Until the next Daily drops, mark strategy that gives away the current Daily's deliveries with a spoiler tag (`>!like this!<`).
9. **English please**, or include an English translation in the post body.

### 2.3 Flair
**Post flair (required, enforced by automod):**
| Flair | Use | Who |
|---|---|---|
| 🏏 Daily | app-created daily posts | mods/app only |
| 🧪 Field Lab | contest entries and announcements (§6) | anyone (entries), mods (announcements) |
| 🎥 Replay | a ball you're proud of (or ashamed of) | anyone |
| ⭐ Ball of the Week | weekly vote thread | mods only |
| 💡 Tips & Technique | guides, reading tells, timing | anyone |
| 🐛 Bug | bug reports (template in wiki) | anyone |
| 🗣️ Feedback | design feedback | anyone |
| 📣 Dev Update | patch notes, roadmap | mods only |
| 💬 Discussion | everything else | anyone |

**User flair (app-assigned where possible, otherwise self-select cosmetic):**
- MVP: streak flair (🔥7, 🔥30, 🔥100), tier badge (Rookie / Pro), and **🥕 Golden Carrot** (last week's #1 Pro, rotates weekly).
- v1.2: ranked division flair (per design §11). Field Lab winners get **🧪 Field Marshal**.
- Self-select: a few cosmetic options (favourite shot: "Cover Driver", "Late Cutter", "Dead Bat Merchant"). No national-team flair at launch, to reduce India/Pakistan-style flamewars. Revisit later.

### 2.4 Sidebar / wiki
**Sidebar widgets:**
- **How to play (60 s):** "Drag from Scout to aim and set power. Lift to swing. Flick up to loft. Watch the bowler's wrist and the ball's seam. Every delivery has an honest tell."
- **Daily schedule:** "New Daily at 00:00 UTC (05:30 IST · 08:00 HKT · 01:00 CET in winter · 11:00 AEDT; recheck at DST changes). Mon Nets · Tue Swing · Wed Bouncers · Thu Spin & rough · Fri Reverse · Sat Chase · Sun Community Field."
- **Links (internal only):** Wiki: How to play · Tells guide · Field Lab rules · Bug template · FAQ.
- **About:** "Scout Smash is free with no purchases, ads, or prizes of monetary value. It's made by u/0xmagicmaker (Nelson), who works at MagicMarkets. Scout is MagicMarkets' mascot, used with permission. The game contains no betting or financial features and links nowhere off Reddit." (No URL.)
- **Report a problem:** "Modmail us or use 🐛 Bug flair." (Devvit Rules require a way to report issues.)

**Wiki pages:** `how-to-play`, `tells` (seam, shine, wrist-cam, run-up), `scoring` (thread bonus, clean-hit), `field-lab` (contest rules, §6), `bug-template`, `faq` (includes "Why is a MagicMarkets mascot here? Is this a betting thing?" No. Answer in §7.2.), `data` (what we store, the 30-day replay TTL, and deletion handling).

### 2.5 AutoModerator basics
Start strict. Loosen it once there's real traffic.

```yaml
# 1. New/low-karma accounts: filter (to modqueue), not remove
type: any
author:
    account_age: "< 3 days"
    combined_karma: "< 10"
    satisfy_any_threshold: true
action: filter
action_reason: "New/low-karma account"
---
# 2. Gambling / crypto / tipster content: remove + modmail
type: any
title+body (includes-word, regex): ['(betting|bets?|odds|bookies?|casino|wager|usdt|crypto|referral|promo ?code|sure ?win|tipster|satta|fantasy ?league)']
action: remove
action_reason: "Rule 3 keyword: {{match}}"
modmail: "Rule 3 removal by automod, please review: {{permalink}}"
---
# 3. Gambling / betting / exchange domains, incl. our own corporate site
type: any
domain+body (includes): ['magicmarkets.com', 'bet365', 'betfair', 'stake.com', '1xbet', 'parimatch', 'dream11', 't.me/', 'wa.me/', 'chat.whatsapp.com']
action: remove
action_reason: "Rule 3/4 link: {{match}}"
---
# 4. Require post flair (reminder comment; remove after mods confirm workflow)
type: submission
~flair_text (regex): '.+'
comment: "Please add a post flair (Rule 7). Your post stays up, but unflaired posts are cleared daily."
comment_stickied: true
---
# 5. Score-pattern top-level comments -> nudge to sticky (don't auto-remove)
type: comment
is_top_level: true
body (includes): ['Scout Smash #']
parent_submission:
    flair_text: "🏏 Daily"
action: filter
comment: "Thanks! Please share scores as a reply to the pinned score comment (Rule 5)."
---
# 6. Low-effort title guard on Field Lab
type: submission
flair_text: "🧪 Field Lab"
body_shorter_than: 40
action: filter
action_reason: "Field Lab entry too short; check format"
```
*Note: keyword lists will false-positive ("bets" in cricket slang is rare, but "odds" appears in normal English). Rule 2 sends a modmail so humans review it. Tune after week 1. Also turn on Reddit's native **Crowd Control**, **Ban Evasion filter**, and **Reputation filter** (or their current equivalents).*

### 2.6 Mod roles
| Role | Account | Permissions | Notes |
|---|---|---|---|
| Owner / top mod / developer | **u/0xmagicmaker** (Nelson) | Everything | Publisher and developer account. Needs "Everything" to install/upgrade the app. Verified email and 2FA. Personal account, so credentials are **not** shared. Bio discloses the MagicMarkets affiliation. |
| Backup mod | a second trusted account (TBD, e.g. co-developer) | Everything | Bus-factor cover so the sub isn't lost if Nelson's account is unavailable. Discloses any MagicMarkets affiliation. u/magicmarkets is **not** a mod, to keep the corporate account out of it. |
| Dev/ops mod | game dev account (TBD) | Posts, Config, Flair, Wiki | Handles Dev Updates, Daily config fixes, Field Lab transcription. |
| Community mods (recruit week 3–4) | 2–3 active players, ideally across time zones (South Asia, UK/EU, AU/NZ) | Posts & Comments, Flair, Mail | Unpaid volunteers, recruited by open application thread. No MagicMarkets employees in this group, so the community has independent voices. |
| AutoModerator | built-in | n/a | §2.5 |
| App account | Devvit app user | n/a | Creates Daily posts and sticky score comments. |

**Mod code:** follow Reddit's Moderator Code of Conduct. Never remove fair criticism of the game or of MagicMarkets. Lock rather than remove when it gets heated. Publish a short mod log summary in each weekly Dev Update.

---

## 3. Seeding plan

### 3.0 How rules were verified (read this)
On 2026-10-15, direct fetches of reddit.com, old.reddit.com, and the JSON rules endpoints from our environment returned **HTTP 403 / timeouts**. Each community below was confirmed to exist through **indexed Reddit posts and mod posts** (URLs cited). Where noted, the rule text comes from **third-party rule mirrors** (ThreadFox, read 2026-10-05/12; Thread Otter, checked Aug 2026). These are secondary sources. **Before posting, open each sub's live rules page and sidebar, and record the date you checked in the tracker.** Where no rules could be confirmed, the plan says so and defaults to "modmail first."

### 3.1 Seeding targets
| # | Community | Confirmed? / sources | What the rules say (as found) | Our plan | Risk |
|---|---|---|---|---|---|
| 1 | **r/GamesOnReddit** (official Devvit games sub, ~109k) | Yes. Devvit launch guide; [ThreadFox 2026-10-05](https://threadfox.vip/rules/gamesonreddit) | 5 rules: on-topic (Developer Platform games); **"No overpromotion… no more than two per week"**; feedback posts **must use "Feedback" flair and have "Feedback" in the title.** Launch guide: "Cross-post gameplay posts to r/GamesOnReddit with the Feedback flair." | Primary channel. Crosspost Daily #1 at L+0 with the Feedback flair. Crosspost the first Sunday Community Field (L+6). **Max 2/week**, always. | Low |
| 2 | **r/Devvit** | Yes. Launch guide; [Feedback Friday post](https://www.reddit.com/r/Devvit/comments/1u3x7v1/how_do_i_crosspost_my_app_here_for_feedback_friday/) | Launch guide recommends Feedback Friday. Current mechanism (per mod reply): use the sub's **"Submit app for feedback"** action. **Cannot crosspost** a Feedback Friday post, and the old flair is gone. | Submit during the private playtest (design wk 11), on a Friday, to get dev feedback before App Review. Also post in Reddit Devs Discord #ideas-and-feedback. A dev-story post after week 4 ("building a deterministic physics sim in Devvit"). | Low |
| 3 | **r/Cricket** (~2M) | Yes. Mod comment on self-promo ([2018](https://www.reddit.com/r/Cricket/comments/9tt2du/question_about_my_podcast/)); low-effort rule changes ([2022 mod post](https://www.reddit.com/r/Cricket/comments/v57pif/a_few_announcements_and_an_important_message/)); [spam policy](https://www.reddit.com/r/Cricket/comments/4oqydn/low_content_posts_and_spam_submissions/) | A mod (u/rreyv) said you can promote "as long as you're legitimately participating in other parts of the subreddit… a ratio of 10:1 other threads:your thread." Low-effort rule (Rule 7, per search summaries) with strict quality enforcement. **Could not confirm the current full rule list.** No published betting rule found, but a betting-operator brand will get extra scrutiny. | **Modmail first** (§3.3). If approved: one text post with GIF and disclosure, ideally during a quiet stretch between big matches, not during a live India/Pakistan/Ashes game. Suggest a "Scout Smash" mention in the daily general thread only if mods prefer. Never repost. | **High** (brand perception) |
| 4 | **r/CricketGames** | Yes, exists. [Welcome post 2026](https://www.reddit.com/r/CricketGames/comments/1w58p7b/welcome_to_rcricketgames_introduce_yourself_and/); [r/redditrequest 2026](https://www.reddit.com/r/redditrequest/comments/1vfe2yb/rcricketgames/) (recently re-moderated) | Scope: cricket browser and video games. **Rules not confirmed.** Small and newly revived. | Modmail the new mod. Offer an intro post and an AMA-style "how the physics works" thread. Very on-topic. | Low–Med |
| 5 | **r/IndianCricket** | Yes. [Rules update post](https://www.reddit.com/r/IndianCricket/comments/1s5cp4e/rules_updated_previous_mess_cleared_and_scope/) | Per search summary: general cricket posts allowed. **"Do not promote gambling or fantasy-league advertising."** | **Optional. Modmail first** and say plainly that Nelson works at MagicMarkets. If mods hesitate, skip. India also restricts betting ads (context: [r/Cricket news thread](https://www.reddit.com/r/Cricket/comments/vb8u9v/indian_government_bans_ads_promoting_online/)), so a betting-brand mascot is sensitive there. | **High** |
| 6 | **r/CricketShitpost** | Yes. [Rule 2 removal text 2026](https://www.reddit.com/r/CricketShitpost/comments/1sna66s/what_happened_to_my_goat/); [manual approval Aug 2026](https://www.reddit.com/r/CricketShitpost/comments/1vso8ft/mod_alright_we_have_had_enough_time_to_reenable/) | Rule 2: "No low quality… or crossposting… No external links and article". Picture memes must be English. **Manual approval re-enabled Aug 2026.** | **No promo posts.** At most, an original funny Scout clip (out-flop or six-binky) as a native meme, no link, disclosed in a comment, once. Or skip entirely. | Med |
| 7 | **r/ipl** | Yes. [Mod post 2026](https://www.reddit.com/r/ipl/comments/1s62lak/the_ipl_is_here_things_are_gonna_be_different_in/) | Per search summary: **no self-promotion; betting promotion prohibited.** | **Do not post.** | n/a |
| 8 | **r/IndieGaming** (~529k) | Yes. [ThreadFox 2026-10-05](https://threadfox.vip/rules/indiegaming) | Account ≥1 week old with posting history. **One submission every two weeks.** No store pages without context, and no "mobile links/link shorteners". **GenAI must be declared** if used anywhere in development or promotion. | One GIF or video post of a sweet-spot cover drive or reading the googly, with a short devlog. Declare any GenAI use (art, audio, code). Link to the r/ScoutSmash post in a comment if allowed. | Med |
| 9 | **r/indiegames** | Yes. [Mod rule post](https://www.reddit.com/r/indiegames/comments/1esd7yf/new_rule_no_more_developer_self_promotion_posts/) | Per search summary: self-promotion allowed with **inline footage** and game details. **No disguised "feedback" posts** (no questions in the title, no store or social links on feedback posts). | Honest showcase post, not a feedback request: GIF, 3-line description, "where to play". | Med |
| 10 | **r/IndieDev** | Yes. [Wiki: developer guide](https://www.reddit.com/r/IndieDev/wiki/developer/); [guidelines](https://www.reddit.com/r/IndieDev/wiki/guidelines/) | Give-and-take participation. No fake feedback questions or repeated posts. Per search summary: ≥7 days old and **20 comment karma** to submit. | A devlog: "Deterministic fixed-point cricket physics in a Reddit post", with the contact-model GIF. Good for credibility. | Low |
| 11 | **r/playmygame** | Yes. [Mod rule explainer](https://www.reddit.com/r/playmygame/comments/1eg08dh/how_to_avoid_having_your_posts_removed_version_2/); [Thread Otter](https://www.threadotter.com/subreddit-rules/playmygame) | Must be free now. **Written description required.** Must be part of the dev team. **Platform flair.** **Max once a month.** **Direct link** required. No false claims about the game. | One post at L+3. Description, direct link to the Daily post, flair as browser/mobile. | Low |
| 12 | **r/WebGames** | Yes. [old.reddit sidebar (indexed)](https://old.reddit.com/r/WebGames/); [ThreadFox](https://threadfox.vip/rules/webgames) | Title must **start with the game's name**. Direct, permanent link to one game. **No sign-up (username + password)**. No games needing non-standard devices. Account ≥7 days with **10 comment karma**. No reposts within 3 months. | **Ask mods first.** A Reddit login may count as "sign-up" (Rule 4). If they say no, skip. | Med (eligibility) |
| — | r/Cricket24_by_BigAnt | Exists ([post](https://www.reddit.com/r/Cricket24_by_BigAnt/comments/1ih36kj/join_new_cricket24_league_on_discord/)) | Rules not checked. Single-title community. | Not planned. Maybe later via modmail. | — |

### 3.2 Seeding rules of thumb
- **Who posts:** Only u/0xmagicmaker, with the disclosure in its bio and in every post. u/magicmarkets doesn't post, comment, or vote on Scout Smash content. No alts, and no colleagues posting "I found this cool game". If colleagues comment, they disclose. Before L-day, the account needs the history these subs require (IndieGaming: ≥1 week with history; IndieDev: 20 comment karma; WebGames: 10 comment karma).
- **Pacing:** Only 1–2 outside subs per day. Never paste the same text everywhere. Write each post in that community's style (Thread Otter's note: "cross-posting the same text everywhere reads as tourist").
- **Disclosure line (outside subs):** "Disclosure: I work at MagicMarkets (a licensed sports-trading exchange) and Scout is their mascot, used with permission. The game is free, has nothing to buy, no betting, odds or crypto, and doesn't link off Reddit."
- **Stay for the comments:** Reply to every comment for 3 hours after posting. Answer the "betting company?" question honestly (§7.2).
- **Never** ask for upvotes, never offer rewards for posting or sharing, never DM users who didn't ask.

### 3.3 Modmail template to sub moderators (draft, not sent)
> **Subject:** Ok to share a free cricket game made on Reddit? (disclosure inside)
>
> Hi mods, I'm Nelson (u/0xmagicmaker). I made **Scout Smash**, a free top-down cricket batting game that runs inside Reddit posts (Reddit's Developer Platform). It's skill-only physics: read the bowler, time the shot, thread the gaps. There's one Daily innings that's the same for everyone.
>
> Full disclosure: I work at MagicMarkets, a licensed sports-trading exchange, and the mascot (Scout the rabbit) is theirs, used with permission. The game credits them. The game has **no betting, odds, money, crypto, purchases, or links off Reddit**, and Reddit has reviewed it under its Devvit Rules [only say this once true]. We'd rather ask than surprise you.
>
> Would you be ok with a single post (GIF plus short description) on [day], or would you prefer we skip or use a megathread? Totally fine if the answer is no.
>
> Thanks, Nelson (u/0xmagicmaker)

---

## 4. First-week calendar (L-day = Monday)

All Daily posts are created by the scheduler at 00:00 UTC (08:00 HKT). "Peak" means roughly 13:00–16:00 UTC, which overlaps the UK afternoon, Indian evening, and Australian night. Adjust after week 1 using r/ScoutSmash traffic stats.

| Day | r/ScoutSmash | Outside (one or two max) |
|---|---|---|
| L-3 (Fri) | Go public. Pin **Welcome** (4.1) and **How to play** (wiki link). Playtesters invited back. | r/Devvit Feedback Friday already done during playtest. Don't repeat. |
| L-2 (Sat) | Practice-only Daily ("Daily #0, unranked") to stress-test the score sticky and share flow. | — |
| **L+0 Mon** | **Daily #1 – Nets** (4.2). Mod comment with tips. Monitor modqueue and verification-mismatch logs hourly. | **r/GamesOnReddit** crosspost (4.3), "Feedback" flair and title. |
| L+1 Tue | Daily #2 – Swing. **💡 "Reading the seam: 3 tells"** (mod guide, GIF). | **r/CricketGames** (if mods OK'd), or r/IndieDev devlog (4.6). |
| L+2 Wed | Daily #3 – Bouncers. **🧪 Field Lab #1 announcement** (4.5). | r/IndieDev devlog, if not posted Tue. |
| L+3 Thu | Daily #4 – Spin & rough. First **🎥 Replay** spotlight (mod picks 3 community replays). | **r/playmygame** (4.7). |
| L+4 Fri | Daily #5 – Reverse (Pro tier; Rookie board unaffected). **📣 Dev Update #1**: bugs fixed, top issues, mod log summary. | **r/Cricket**, only if mods approved (4.4). |
| L+5 Sat | Daily #6 – Chase scenario. **⭐ Ball of the Week #1** vote thread (top-voted wins next week's showcase. Votes happen on comments inside our own sub. No vote requests off-sub). | r/IndieGaming *or* r/indiegames (4.8). One only, the other in week 2. |
| L+6 Sun | Daily #7 – "Community Field" slot. For week 1 this is a **dev-designed field** (no entries yet), titled "Field Lab preview". Field Lab #1 entries close at 23:59 UTC. **🥕 Golden Carrot #1** crowned. | r/GamesOnReddit 2nd crosspost (Community Field, "Feedback" in title). That's the 2/week cap. |

**Week-1 hard rule:** if verification mismatches exceed 1% or crashes spike, pause all outside seeding and fix first. A broken first impression in r/Cricket can't be undone.

### 4.1 Welcome post (pinned, r/ScoutSmash)
**Title:** Welcome to r/ScoutSmash 🏏🐇: one innings a day, same balls for everyone
**Flair:** 📣 Dev Update
> Scout Smash is a free cricket batting game that runs right here in Reddit posts.
>
> **How it works**
> - A new **Daily** drops every day at 00:00 UTC. Twelve balls. Everyone faces the same deliveries.
> - **Drag** from Scout to aim and set power, **lift** to swing, **flick up** to loft. Front foot or back foot with the lower strip.
> - Every delivery has an **honest tell**: seam angle, shine, the bowler's wrist in the release cam, the run-up. Learn to read them and the game opens up.
> - Physics, not dice. Same inputs plus same ball gives the same result. Your score is re-simulated on the server, so the leaderboard is clean.
>
> **Boards:** Rookie and Pro. Start on Rookie, finish the 5 short lessons, then go hunt the Pro board.
>
> **Share your score** with the button after your innings. It posts *as you* in reply to the pinned score comment. It's optional and never needed to play.
>
> **Weekly stuff:** 🧪 Field Lab (design the field that stops everyone), ⭐ Ball of the Week, 🥕 Golden Carrot for the week's #1.
>
> **Who made this?** Me, u/0xmagicmaker (Nelson). I work at MagicMarkets, and Scout is their mascot, used with permission. The game credits them. There's nothing to buy, no ads, no betting, no odds, and no links off Reddit. Just cricket. See Rule 3.
>
> Bugs → 🐛 flair or modmail. Ideas → 🗣️ Feedback. See you at the crease.

### 4.2 Daily #1 (app-created post + mod sticky comment)
**Post title (app):** Scout Smash #1 · Monday Nets: Scout vs Today's Field
**Sticky score comment (app account):** "🏏 **Share your Daily #1 score here.** Reply to this comment using the Share button in-game (it posts as you)."
**Mod comment:**
> First ever Daily! Monday is **Nets**: a gentle swing pacer, a forgiving pitch, and a slow outfield. Two tips: **wait for it** (almost everyone is early on day one), and on Pro, **watch the seam** in the first moments after release. It tells you which way the ball will move. Post your best ball with 🎥 Replay flair.

*(Before posting, check the tip against the sim's swing convention.)*

### 4.3 r/GamesOnReddit crosspost
**Title:** Feedback: Scout Smash, a daily physics cricket batting game (same 12 balls for everyone)
**Flair:** Feedback
**First comment (from OP):**
> Hi! I made this. Disclosure: I work at MagicMarkets and Scout is their mascot, used with permission. The game has no betting, purchases, or outbound links. It's top-down cricket batting where everything is physics: bat face, swing speed, sweet spot, edges, seam, swing, and spin. Looking for feedback on: (1) is the drag-to-aim plus lift-to-swing control clear in your first 3 balls? (2) Rookie vs Pro difficulty, (3) phone performance. Thanks for playing!

### 4.4 r/Cricket (only with mod approval)
**Title:** I built a free cricket batting game where you have to read the seam and the wrist. It plays inside Reddit. [OC]
*(Adjust the title format to whatever the mods specify.)*
> **[GIF: Scout leaving an outswinger, then driving the inswinger through the gap]**
>
> I've always wanted a cricket game where *reading* the bowler is the skill, not just timing a button. Scout Smash is a top-down batting game. Every ball is simulated: conventional swing, seam off the deck, drift and dip, turn out of the rough, pitch wear. Each delivery has a real tell you can learn: seam position, shine, wrist position at release.
>
> One ranked Daily innings, same deliveries for everyone, ~1 minute.
>
> Disclosure: I work at MagicMarkets (a licensed sports-trading exchange) and Scout is their mascot, used with permission. The game is free, has nothing to buy, and has no betting, odds, or links anywhere. It runs in r/ScoutSmash. The mods OK'd this one post. Happy to answer anything about how the physics works.

### 4.5 Field Lab #1 announcement (r/ScoutSmash)
**Title:** 🧪 Field Lab #1: "Shut the Cover Drive." Set the field that stops Scout's favourite shot
**Flair:** 🧪 Field Lab
> **Brief:** Swing pacer, new ball, good length outside off. Pro tier. Design a 9-fielder setting (plus keeper and bowler) to stop off-side runs without leaking on the leg side.
>
> **How to enter:** one top-level comment, using position codes from the wiki list only (e.g. `1S 2S GU PT CV MO MN SL FL`). Add up to 2 sentences on your plan.
>
> **Laws:** max 2 fielders behind square on the leg side, max 5 on the leg side.
>
> **Judging:** entries close Sun 23:59 UTC. We run the top 10 most-upvoted *legal* entries through the sim against a fixed bank of recorded community innings (published afterwards). Fewest runs conceded per 12 balls wins. Ties go to most wickets. Results and full numbers will be posted.
>
> **Prize:** your field becomes the **Sunday Community Field** with your username credited on the post, plus 🧪 Field Marshal flair. Nothing of monetary value.
>
> One entry per person. Please don't ask for upvotes here or elsewhere. Entries that do will be removed.

### 4.6 r/IndieDev devlog
**Title:** Deterministic, fixed-point cricket physics so a server can re-simulate every innings (Devvit/Phaser devlog)
> [GIF: contact zoom showing sweet spot vs edge]
> Short write-up: 240 Hz fixed step, Q16.16 math, trig via lookup tables, and an input-event log (~1–3 KB) that doubles as replay, ghost, and anti-cheat payload. Contact model: continuous trigger error, then arc position, face angle, and bat speed; a Gaussian sweet spot; an edge regime with physical carry. What surprised us… [2–3 honest lessons]. The game is free on Reddit (r/ScoutSmash). Disclosure: I work at MagicMarkets, whose mascot Scout is.

### 4.7 r/playmygame
**Title:** Scout Smash: free daily cricket batting game, physics-based, plays in your browser or the Reddit app
**Flair:** platform (browser/mobile, per the sub's flair list)
> **What it is:** top-down cricket batting. Drag to aim and set power, lift to swing, flick to loft. Read seam, shine, and wrist tells to pick swing and spin.
> **Free?** Fully free, no purchases.
> **Length:** about 1 minute per Daily plus optional Nets practice.
> **I'm the developer** (u/0xmagicmaker). Disclosure: I work at MagicMarkets, and Scout is their mascot. Specific feedback wanted: control clarity in the first 3 balls; whether the Rookie tutorial explains the tells.
> **Play:** [direct link to the Daily post in r/ScoutSmash]

### 4.8 r/IndieGaming / r/indiegames
**Title:** Scout Smash: a cricket batting game where you have to read the bowler's wrist to pick the googly
> [Video 15–20 s: release-cam inset → googly → Scout plays for leg-break, edges; replay → second attempt reads it, drives for four]
> Free top-down cricket batting on Reddit. Real physics for swing, seam, drift, dip, and turn. One daily innings, same for everyone. Made by me. Disclosure: I work at MagicMarkets, and Scout is their mascot, used with permission. There are no purchases. **GenAI disclosure:** [state honestly: e.g., "none" / "used for X"]. Play in r/ScoutSmash.

---

## 5. Ongoing cadence (weeks 2–4)
- **Daily:** app post plus sticky. A mod tip comment on themed days (Tue/Thu/Fri).
- **Weekly:** Field Lab (announce Wed, close Sun, run winner the following Sun) · Ball of the Week (Sat) · Golden Carrot (Sun) · Dev Update (Fri).
- **Outside:** ≤2 r/GamesOnReddit posts/week. Every remaining sub from §3.1 at most once in the first month, staggered (r/IndieGaming ≥2 weeks apart; r/playmygame ≤1/month; r/WebGames only with mod approval).
- **Week 3:** open the community mod application thread.
- **Week 4:** retrospective post with public stats (median scores, dot-ball %, most-read tell), and a dev-story pitch to r/Devvit.
- **Featuring:** after week 2, if retention is healthy, apply via Reddit's "Get featured" guide (r/GamesOnReddit launch pad / banner).

---

## 6. Community field-design contests ("Field Lab")

**Feasibility note.** The design puts the in-app field editor and community fields in **v1.2**, but the weekday schedule has Sunday as "Community Field" from day one. Until v1.2, run Field Lab as a **comment-based contest**. Entries use position codes from the fixed library (design §7.1). The dev mod transcribes the winner into the Sunday daily config. Codes are a predefined dictionary, which fits the Devvit "limited forms of expression" guidance for in-app content.

**Formats (rotate):**
1. **Shut the Shot.** Stop a named shot family (cover drive, cut, sweep) for a given bowler and pitch.
2. **Trap Plan.** Design a catching field for a specific delivery plan (e.g., "4th-stump swing with 3 slips" or "leg-side bouncer trap"), scored on wickets.
3. **Rough & Ready.** A spinner's field on a worn pitch with footmarks (once footmarks ship in v1.1).
4. **Death Overs.** Defend 14 off 6 (Sat Chase tie-in), scored on win rate against recorded chase innings.
5. **Captain's Policy (v1.2+).** Submit a reactive rule ("after a boundary through cover, move mid-off to deep cover"), chosen from a menu of conditions and moves.

**Fair judging:**
- Upvotes only shortlist entries (top 10 legal ones). The sim decides the winner against a published bank of recorded community inputs, so popularity can't beat performance. Publish the bank seed and all results.
- Enforce real fielding restrictions (≤2 behind square on the leg side, ≤5 on the leg side). Add optional powerplay-ring rules for themed weeks.
- One entry per account. Accounts must be ≥7 days old to win (anti-alt). No vote solicitation, so off-sub brigading means disqualification.

**Prizes:** recognition only: credit on the Sunday post, 🧪 Field Marshal flair, a cosmetic cap when cosmetics ship. **Nothing of monetary value, no merch from the exchange, no codes.** This keeps contests clear of sweepstakes law and Rule 3 optics.

**Other community content:** Ball of the Week (replays, voted by comment upvotes in-sub); "Name the next critter bowler" (poll from a mod shortlist, no free-text names in-app); Tells Guide wiki that players can edit.

---

## 7. Messaging and FAQ

### 7.1 One-liners
- "Thread the gaps. Read the hand."
- "One innings a day. Same balls for everyone. Physics decides."
- "Free. No purchases. No betting. Just cricket."

### 7.2 "Isn't MagicMarkets a betting company?" / "Why does a dev account post a betting brand's mascot?" (approved answer)
> Fair question. I'm Nelson. I work at MagicMarkets, a licensed sports-trading exchange, and Scout is their mascot. I'm using Scout with their permission, and the game credits them. I publish it from my own account, but I'm not hiding that link. That's why it's in the sidebar and every post. The game itself has nothing to do with the exchange: no money, no odds, no predictions on real matches, nothing to buy, and no links off Reddit [and Reddit reviewed it, once true]. If you ever see betting content here, report it. It's banned in r/ScoutSmash for everyone, including me.

*If asked "is this an ad?": "It's a game I made with a company mascot I have permission to use, and I've disclosed that. There's nothing to sign up for or buy, and no link to the company." Don't name products, don't link, don't argue. Answer once and move on. Never deny or downplay the affiliation.*

---

## 8. Metrics to watch

**Health (watch hourly in week 1)**
- Server verification **mismatch rate**. Target <0.5%. Above 1% means pause seeding.
- Re-sim CPU per submission (design target <1 s, ideally <200 ms) and `/submit` p95 latency.
- Client crash and error rate. Frame rate on low-end Android (target 60 fps).
- Daily scheduler success (post created by 00:05 UTC, sticky present).

**Acquisition**
- Daily-post views, unique players per Daily, and **play rate** (players ÷ post viewers).
- r/ScoutSmash subscribers (net/day). Traffic source split (own sub vs GamesOnReddit vs each seeded sub). Use a distinct post per seed, not link tracking codes.
- Upvote ratio and comment count per seed post. Removed-post count per sub (a removal is a signal to stop there).

**Activation and learning**
- Tutorial completion (lessons 1–5) and step drop-off.
- First-innings funnel: open → first ball faced → innings finished → share tapped.
- Rookie → Pro board graduation within 7 days.

**Retention and engagement**
- D1 / D7 / D28 retention (Daily ranked attempts by returning users) and streak distribution.
- Dwell time on Daily posts (Reddit's launch guide: "clicks, dwell time, and voting" drive organic reach).
- Share rate (voluntary score comments ÷ finished innings). Must stay voluntary.
- Field Lab entries/week, Ball of the Week votes, Replay posts/week.

**Balance (from design §21 targets)**
- Daily Pro median ≈ 25 runs, top 1% ≈ 70, dot-ball % ≈ 35, wickets/innings ≈ 1.8.
- Sweet-spot %, timing error distribution, and read accuracy per bowler type. Tells that almost nobody reads are too subtle. Tells that everybody reads are too loud.
- Leaderboard outliers (top-0.1% scores, very low timing variance) to review for exploits.

**Trust and safety**
- Automod Rule-3 hits/day (betting spam pressure), reports/day, modqueue age, bans.
- Sentiment: count of "betting company" questions or complaints per seed post and in our sub.
- Data compliance: deletion triggers processed (post/comment/account deletes), replay TTL (30 d) honoured.

---

## 9. Risks and mitigations

| Risk | Likelihood / impact | Mitigation |
|---|---|---|
| **Reddit rejects or limits the app** because of the restricted-industry rule ("gambling… financial and cryptocurrency products"). The personal publisher doesn't remove this, since the mascot and credit are MagicMarkets'. | Med / **Critical** | Ask in writing before launch (companion note). Keep the zero-money design. Offer changes: drop the credit, re-skin Scout as an unbranded rabbit, add a disclaimer. Don't launch publicly until answered. |
| **Personal account seen as hiding the brand** (deception, astroturf) | Med / High | Disclose everywhere (§0.1), including the account bio. u/magicmarkets stays out. Never deny or downplay. |
| **IP / employment ambiguity** (Scout licence, who owns the game, Developer Funds payouts, employer marketing rules) | Med / High | Written permission from MagicMarkets. Internal agreement on ownership and payouts. Compliance sign-off before App Review. |
| **Handle optics** ("0x" crypto connotation, similar to "MagicMarkets") | Med / Low–Med | Disclose up front. Keep crypto out of all copy. Consider a neutral dev account before the first publish (can't move later without Reddit's help). |
| **Single point of failure** (one personal account owns the app and sub) | Low / High | Backup mod with Everything. 2FA. Ask Reddit how app ownership transfers if needed. |
| **Read as stealth gambling marketing** by cricket communities, especially in India (betting-ad sensitivities) | High / High | Modmail first. Full disclosure. Skip r/ipl. r/IndianCricket is optional. Prepared FAQ answer. No exchange links or names in posts. Lead with craft (physics devlog), not brand. |
| **Future scope creep toward the exchange** (someone asks to add "predict the match", odds-styled UI, or links) | Med / Critical | Written red lines (§0) owned by Nelson. Any such change needs Reddit's written approval *and* re-review, which the Devvit Rules require for every published change. |
| **Self-promo removals / bans** in seeded subs (low account age/karma on u/0xmagicmaker) | Med / Med | Two weeks of genuine participation first. Follow each sub's cap. Stop on the first removal and modmail to ask why. Never repost. |
| **Seeding verified via mirrors only** (reddit.com blocked our fetches); rules may differ | Med / Med | Re-read live rules before every post. Log the date checked. Default to modmail when unsure. |
| **Vote manipulation / astroturfing** perception (staff voting, alts) | Low / High | Staff policy: no voting on our own seed posts, no alts. Contest judging is sim-based, not votes. |
| **Leaderboard cheating** | Med / Med | Server re-sim of input logs. Mismatch means unranked. Outlier review. Rate limits. Ghosts make fishy runs visible. |
| **Determinism bugs across devices** (fixed-point, LUT) | Med / High | CI determinism suite (design wk 1–2). Mismatch-rate alert. Treat >1% as a launch-blocking incident. |
| **Controls confusing on mobile** (flick and curl modifiers) | Med / High | Playtest week 11. Fallback on-screen modifier buttons. Tutorial lessons 1–3 only use drag and lift. |
| **App Review delay / holiday pause** (MVP review lands ~January) | Med / Med | Submit with full README and a test subreddit. Check pause dates. Batch updates weekly (launch guide advice). |
| **Toxicity** (national rivalries, India–Pakistan flamewars) | Med / Med | No national flair at launch. Rule 1. Crowd Control. Recruit cross-region mods. |
| **Betting/tipster spam drawn to a cricket sub tied to an exchange** | High / Med | Automod Rules 2–3. Domain list. Reputation and ban-evasion filters. Fast bans. |
| **Field Lab before the editor exists** (v1.2) | High / Low | Comment-code workflow (§6). Dev mod transcribes. Publish the config for transparency. |
| **Privacy / deletion non-compliance** (replays, usernames on boards) | Low / High | Implement PostDelete/CommentDelete/account-delete handlers. 30-day TTL on replays. Remove deleted users from leaderboards and ghosts. Document on the `data` wiki page. |
| **Third-party IP** (real player names, team kits, "Stick Cricket"-like look) | Low / Med | Critter bowlers only. No real names or logos. Original art. The Devvit Rules forbid external trademarks without permission. |
| **Real venue names and likeness** (Eden Gardens, Lord's, MCG; decided 16 Oct) | Med–High / High | The Melbourne Cricket Club requires prior written approval and may charge fees for any commercial use of "MCG" or the ground's likeness ([MCG brand requests](https://www.mcg.org.au/news/media-contacts/image-and-brand-usage-requests)). Marylebone Cricket Club grants no licence to Lord's marks ([Lord's terms](https://www.lords.org/information/terms-of-use)). Approach the CAB for Eden Gardens. **Launch with city labels and an inspired-by look. Apply for licences in parallel (drafts need Nelson's approval; nothing has been sent). Swap in names only with written permission.** No crests and no real sponsors. |
| **Bowler pun names** (Shane Warren, Glenn McGrass, etc.) | Low / Med | Affectionate puns, never a real full name or likeness. Include them in the counsel review, and keep a list of alternatives so any can be swapped. |

---

## 10. Pre-launch checklist
- [ ] Venue rights: for each ground, either written permission is filed, **or** it ships with a city label, an inspired-by look, and no crests or sponsors (brief §6.3). Counsel has signed off.
- [ ] Performance: p95 frame time ≤ 16.6 ms on a Pixel 6a or Galaxy A54 in the Reddit app webview, and 30 fps on Low on a Galaxy A14 (brief §13).
- [ ] Written answer from Reddit on the publisher/affiliation questions (companion note) filed.
- [ ] Written permission from MagicMarkets for Scout and the credit. Ownership, payouts and compliance sign-off agreed.
- [ ] u/0xmagicmaker: verified email, 2FA, disclosure in bio, age/karma meets §0.2 gates. Backup mod added.
- [ ] App description and README state the relationship (Devvit Rules: "accurate information about your relationship with… any other person or entity").
- [ ] App approved in App Review. README states the safeguards explicitly.
- [ ] In-app audit: no MagicMarkets logo files, URLs, odds/price-like UI, currency, or codes. Credit text only.
- [ ] Score share: explicit button, posts as user, replies to sticky, not required for progress.
- [ ] Deletion triggers and TTLs live. `data` wiki page published.
- [ ] r/ScoutSmash rules, flair, automod, wiki, and mod team in place. 2FA on u/0xmagicmaker and the backup mod.
- [ ] Posting accounts meet the age and karma gates for the target subs.
- [ ] Live rules re-checked and dated for every sub in §3.1. Modmail replies logged.
- [ ] Crash, mismatch, and latency dashboards and alert thresholds set.
