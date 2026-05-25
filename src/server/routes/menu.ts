import { Hono } from 'hono';
import type { MenuItemRequest, UiResponse } from '@devvit/web/shared';
import { context, reddit } from '@devvit/web/server';
import type { T1, T3 } from '@devvit/shared-types/tid.js';

import { createPost } from '../core/post';
import {
  getConfiguredRules,
  logViolation,
  normalizeConfirmedAction,
  normalizeSelectValue,
  normalizeSeverity,
  updateViolationActionOutcome,
  type ConfirmedAction,
  type RuleOption,
  type Severity,
  type TargetType,
  type ViolationRecord,
} from '../core/rule-ladder';

export const menu = new Hono();

type RuleViolationInitData = {
  targetId: string;
  targetType: 'post' | 'comment';
  authorName: string;
  targetPermalink: string;
  targetTitle: string;
};

type RuleViolationForm = RuleViolationInitData & {
  rule: string | string[];
  severity: Severity | Severity[];
  moderatorAction?: ConfirmedAction | ConfirmedAction[];
  note?: string;
};

type ResolvedTarget = {
  targetId: string;
  targetType: TargetType;
  authorName: string;
  targetPermalink: string;
  targetTitle: string;
};

const trimText = (value: string | undefined, maxLength: number) => {
  const normalized = (value || '').replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 3)}...`;
};

const thingId = (id: string) => id as T1 | T3;

const resolveTarget = async (
  targetId: string,
  fallbackType?: string
): Promise<ResolvedTarget> => {
  if (targetId.startsWith('t1_') || fallbackType === 'comment') {
    const comment = await reddit.getCommentById(targetId as T1);
    return {
      targetId,
      targetType: 'comment',
      authorName: comment.authorName || '[deleted]',
      targetPermalink: comment.permalink,
      targetTitle: trimText(comment.body, 90) || 'Comment',
    };
  }

  const post = await reddit.getPostById(targetId as T3);
  return {
    targetId,
    targetType: 'post',
    authorName: post.authorName || '[deleted]',
    targetPermalink: post.permalink,
    targetTitle: trimText(post.title, 90) || 'Post',
  };
};

const findRule = (rules: RuleOption[], value: string) =>
  rules.find((rule) => rule.value === value) || rules[0] || {
    label: 'Rule violation',
    value: 'rule_violation',
  };

const buildModNote = (input: {
  ruleLabel: string;
  severity: Severity;
  countForRule: number;
  recommendation: string;
  note: string;
}) =>
  trimText(
    [
      `RuleLadder: ${input.ruleLabel}`,
      `severity ${input.severity}`,
      `count ${input.countForRule}`,
      input.recommendation,
      input.note,
    ]
      .filter(Boolean)
      .join(' | '),
    250
  );

const addRuleLadderModNote = async (record: ViolationRecord) => {
  await reddit.addModNote({
    subreddit: context.subredditName,
    user: record.username,
    redditId: thingId(record.targetId),
    label: record.rule.includes('spam') ? 'SPAM_WARNING' : 'ABUSE_WARNING',
    note: buildModNote(record),
  });
};

const performConfirmedAction = async (
  action: ConfirmedAction,
  record: ViolationRecord
) => {
  if (action === 'log_only') return 'Logged only';

  if (action === 'remove_content') {
    await reddit.remove(thingId(record.targetId), false);
    return 'Content removed';
  }

  if (action === 'add_mod_note') {
    await addRuleLadderModNote(record);
    return 'Mod note added';
  }

  const duration = action === 'temp_ban_7' ? 7 : 3;
  await reddit.banUser({
    username: record.username,
    subredditName: context.subredditName,
    context: record.targetId,
    duration,
    reason: `RuleLadder: ${record.ruleLabel}`,
    note: buildModNote(record),
    message: `You have received a ${duration}-day ban from r/${context.subredditName} for repeated rule violations. Rule: ${record.ruleLabel}.`,
  });
  return `${duration}-day temporary ban issued`;
};

const ruleOptionsForForm = (rules: RuleOption[]) =>
  rules.map((rule) => ({
    label: rule.label,
    value: rule.value,
  }));

menu.post('/dashboard', async (c) => {
  try {
    const post = await createPost();

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating RuleLadder dashboard: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create RuleLadder dashboard',
      },
      400
    );
  }
});

menu.post('/test', async (c) => {
  const input = await c.req.json<MenuItemRequest>().catch(() => undefined);
  return c.json<UiResponse>({
    showToast: `RuleLadder menu is working${input ? ` on ${input.location}` : ''}`,
  });
});

menu.post('/log-violation', async (c) => {
  try {
    const input = await c.req.json<MenuItemRequest>();
    const [target, rules] = await Promise.all([
      resolveTarget(input.targetId, input.location),
      getConfiguredRules(),
    ]);

    return c.json({
      showForm: {
        name: 'ruleViolationForm',
        form: {
          title: 'Log Rule Violation',
          description: `u/${target.authorName} on ${target.targetType}: ${target.targetTitle}`,
          fields: [
            {
              type: 'select',
              name: 'rule',
              label: 'Rule broken',
              required: true,
              options: ruleOptionsForForm(rules),
              defaultValue: [rules[0]?.value ?? 'spam'],
            },
            {
              type: 'select',
              name: 'severity',
              label: 'Severity',
              required: true,
              options: [
                { label: 'Low', value: 'low' },
                { label: 'Medium', value: 'medium' },
                { label: 'High', value: 'high' },
              ],
              defaultValue: ['low'],
            },
            {
              type: 'paragraph',
              name: 'note',
              label: 'Moderator note',
              required: false,
            },
            {
              type: 'select',
              name: 'moderatorAction',
              label: 'Confirmed action',
              helpText: 'RuleLadder never escalates unless you choose an action here.',
              required: true,
              options: [
                { label: 'Log only', value: 'log_only' },
                { label: 'Remove content', value: 'remove_content' },
                { label: 'Add mod note', value: 'add_mod_note' },
                { label: 'Issue 3-day ban', value: 'temp_ban_3' },
                { label: 'Issue 7-day ban', value: 'temp_ban_7' },
              ],
              defaultValue: ['log_only'],
            },
          ],
          acceptLabel: 'Log violation',
        },
        data: target,
      },
    });
  } catch (error) {
    console.error(`Error opening RuleLadder form: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'RuleLadder could not read that post or comment',
      },
      400
    );
  }
});

menu.post('/rule-violation-submit', async (c) => {
  try {
    const values = await c.req.json<RuleViolationForm>();
    const rules = await getConfiguredRules();
    const rule = findRule(rules, normalizeSelectValue(values.rule));
    const severity = normalizeSeverity(normalizeSelectValue(values.severity));
    const confirmedAction = normalizeConfirmedAction(
      normalizeSelectValue(values.moderatorAction)
    );
    const target = await resolveTarget(values.targetId, values.targetType);
    const record = await logViolation({
      username: target.authorName,
      rule: rule.value,
      ruleLabel: rule.label,
      severity,
      note: trimText(values.note, 500),
      targetId: target.targetId,
      targetType: target.targetType,
      targetTitle: target.targetTitle,
      targetPermalink: target.targetPermalink,
      confirmedAction,
    });

    let actionOutcome = 'Logged only';
    let actionFailed = false;

    try {
      actionOutcome = await performConfirmedAction(confirmedAction, record);
    } catch (error) {
      actionFailed = true;
      actionOutcome = `Action failed: ${
        error instanceof Error ? error.message : 'unknown error'
      }`;
      console.error(`RuleLadder action failed: ${error}`);
    }

    await updateViolationActionOutcome(record, actionOutcome);

    const message = [
      `Logged ${record.ruleLabel} for u/${record.username}`,
      `${record.countForRule} violation(s) for this rule`,
      `Recommendation: ${record.recommendation}`,
      actionOutcome,
    ].join('. ');

    return c.json<UiResponse>({
      showToast: {
        text: trimText(message, 300),
        appearance: actionFailed ? 'neutral' : 'success',
      },
    });
  } catch (error) {
    console.error(`Error logging RuleLadder violation: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'RuleLadder could not log this violation',
      },
      400
    );
  }
});

