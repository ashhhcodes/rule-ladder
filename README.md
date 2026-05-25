# RuleLadder

RuleLadder is a Devvit-powered Reddit moderation assistant that helps moderation teams track repeat rule violations, recommend escalation actions, and maintain moderation consistency through an interactive dashboard workflow.

---

# Features

* Interactive moderation dashboard
* Log rule violations through a moderator workflow form
* Repeat offender tracking
* Escalation recommendations based on severity and repeat counts
* Moderator notes and audit trail support
* Dynamic moderation counters and analytics
* Rule activity insights
* Redis-backed moderation history storage
* Safe moderation workflow with moderator-confirmed actions

---

# Problem

Moderators often struggle to consistently track repeat offenders across growing communities. Escalation decisions are frequently manual, inconsistent, and difficult to audit.

RuleLadder centralizes moderation workflows by helping moderators:

* log violations,
* track repeat offenders,
* maintain moderation consistency,
* and reduce repetitive moderation work.

---

# How It Works

1. Moderators open the RuleLadder dashboard
2. A moderator logs a rule violation
3. RuleLadder tracks the violation history
4. The system recommends escalation actions
5. Moderators review recent activity and repeat offenders

---

# Tech Stack

* Devvit
* TypeScript
* React
* tRPC
* Redis
* TailwindCSS

---

# MVP Features

* Dashboard-based moderation workflow
* Configurable subreddit rules
* Severity and moderator note support
* Repeat violation tracking
* Escalation recommendation engine
* Recent violation activity feed
* Rule analytics and moderation insights

---

# Safety Posture

RuleLadder records moderation activity first and only performs moderation actions explicitly initiated by moderators. It does not automatically ban users or remove content in the background.

---

# Local Development

```bash
npm install
npx devvit playtest ptahaajkyahuagonewild
```

Open the playtest URL and access the RuleLadder dashboard from subreddit moderator tools.

---

# Useful Commands

```bash
npm run type-check
npm run lint
npm run test
npm run build
npx devvit upload
```

---

# Future Improvements

* Native post/comment contextual moderation actions
* Weekly moderation digest
* Exportable moderation audit logs
* Configurable escalation policies
* Advanced moderation analytics

---

# GitHub Repository

https://github.com/ashhhcodes/rule-ladder

Built for the Reddit Devvit Hackathon.
