# RuleLadder

RuleLadder is a Devvit moderation app that helps mod teams track repeat rule violations and apply escalation steps consistently.

## MVP Features

- Post and comment menu action for moderators: **Log Rule Violation**.
- Configurable subreddit rules in app settings.
- Severity and moderator note capture through a native Reddit form.
- Redis-backed per-user and per-rule violation history.
- Escalation recommendations based on repeat counts.
- Optional confirmed actions: log only, remove content, add mod note, issue 3-day ban, or issue 7-day ban.
- Dashboard custom post with recent violations, repeat offenders, rule volume, and thresholds.

## Local Playtest

```powershell
npm install
npx devvit playtest ptahaajkyahuagonewild
```

Open the playtest URL, then use the normal Reddit post/comment overflow menu as a moderator.

## Configuration

Subreddit moderators can configure these install settings:

- Rule names, one per line.
- Final warning threshold.
- Temporary ban threshold.
- Long ban review threshold.

## Safety Posture

RuleLadder records the violation first and only performs moderation actions explicitly selected by the moderator in the form. It does not auto-ban or auto-remove content in the background.

## Useful Commands

```powershell
npm run type-check
npm run lint
npm run test
npm run build
npx devvit upload
```
