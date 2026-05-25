import { context, reddit, redis, settings } from '@devvit/web/server';

export type Severity = 'low' | 'medium' | 'high';
export type TargetType = 'post' | 'comment';

export type ConfirmedAction =
  | 'log_only'
  | 'remove_content'
  | 'add_mod_note'
  | 'temp_ban_3'
  | 'temp_ban_7';

export type RuleOption = {
  label: string;
  value: string;
};

export type RuleLadderThresholds = {
  finalWarningThreshold: number;
  tempBanThreshold: number;
  longBanThreshold: number;
};

export type ViolationRecord = {
  id: string;
  subredditName: string;
  username: string;
  rule: string;
  ruleLabel: string;
  severity: Severity;
  note: string;
  targetId: string;
  targetType: TargetType;
  targetTitle: string;
  targetPermalink: string;
  modName: string;
  countForRule: number;
  totalForUser: number;
  recommendation: string;
  confirmedAction: ConfirmedAction;
  actionOutcome: string;
  createdAt: string;
};

export type DashboardData = {
  subredditName: string;
  username: string;
  generatedAt: string;
  rules: RuleOption[];
  thresholds: RuleLadderThresholds;
  totals: {
    violations: number;
    users: number;
    rules: number;
  };
  recent: ViolationRecord[];
  topUsers: Array<{
    username: string;
    count: number;
  }>;
  topRules: Array<{
    rule: string;
    label: string;
    count: number;
  }>;
};

const DEFAULT_RULES = [
  'Spam',
  'Personal attacks',
  'Off-topic',
  'Low effort',
];

const FALLBACK_THRESHOLDS: RuleLadderThresholds = {
  finalWarningThreshold: 2,
  tempBanThreshold: 3,
  longBanThreshold: 4,
};

const subredditKey = () =>
  `ruleladder:${(context.subredditName || 'unknown').toLowerCase()}`;

const keys = () => {
  const base = subredditKey();
  return {
    recent: `${base}:recent`,
    rules: `${base}:rules`,
    total: `${base}:total`,
    users: `${base}:users`,
    record: (id: string) => `${base}:record:${id}`,
    ruleTotal: (rule: string) => `${base}:rule:${rule}:total`,
    userRule: (username: string, rule: string) =>
      `${base}:user:${username.toLowerCase()}:rule:${rule}`,
    userTotal: (username: string) => `${base}:user:${username.toLowerCase()}:total`,
  };
};

const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'rule';

const uniqueRules = (rules: string[]) => {
  const seen = new Set<string>();
  return rules
    .map((rule) => rule.trim())
    .filter(Boolean)
    .map((label) => ({ label, value: slugify(label) }))
    .filter((rule) => {
      if (seen.has(rule.value)) return false;
      seen.add(rule.value);
      return true;
    });
};

const coerceThreshold = (value: unknown, fallback: number) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 1) return fallback;
  return Math.floor(numeric);
};

export const getConfiguredRules = async (): Promise<RuleOption[]> => {
  const configured = await settings.get<string>('rules');
  const rules = uniqueRules((configured || DEFAULT_RULES.join('\n')).split('\n'));
  return rules.length > 0 ? rules : uniqueRules(DEFAULT_RULES);
};

export const getThresholds = async (): Promise<RuleLadderThresholds> => ({
  finalWarningThreshold: coerceThreshold(
    await settings.get<number>('finalWarningThreshold'),
    FALLBACK_THRESHOLDS.finalWarningThreshold
  ),
  tempBanThreshold: coerceThreshold(
    await settings.get<number>('tempBanThreshold'),
    FALLBACK_THRESHOLDS.tempBanThreshold
  ),
  longBanThreshold: coerceThreshold(
    await settings.get<number>('longBanThreshold'),
    FALLBACK_THRESHOLDS.longBanThreshold
  ),
});

export const normalizeSelectValue = (value: string | string[] | undefined) => {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
};

export const normalizeSeverity = (value: string): Severity => {
  if (value === 'medium' || value === 'high') return value;
  return 'low';
};

export const normalizeConfirmedAction = (value: string): ConfirmedAction => {
  if (
    value === 'remove_content' ||
    value === 'add_mod_note' ||
    value === 'temp_ban_3' ||
    value === 'temp_ban_7'
  ) {
    return value;
  }
  return 'log_only';
};

export const getRecommendation = (
  countForRule: number,
  severity: Severity,
  thresholds: RuleLadderThresholds
) => {
  if (countForRule >= thresholds.longBanThreshold) {
    return 'Review for a 7-day ban or permanent-ban discussion';
  }

  if (countForRule >= thresholds.tempBanThreshold) {
    return 'Consider a 3-day temporary ban';
  }

  if (severity === 'high' && countForRule >= thresholds.finalWarningThreshold) {
    return 'Review for a temporary ban';
  }

  if (countForRule >= thresholds.finalWarningThreshold) {
    return 'Send a final warning';
  }

  return severity === 'high' ? 'Send a strong warning' : 'Send a warning';
};

export const logViolation = async (input: {
  username: string;
  rule: string;
  ruleLabel: string;
  severity: Severity;
  note: string;
  targetId: string;
  targetType: TargetType;
  targetTitle: string;
  targetPermalink: string;
  confirmedAction: ConfirmedAction;
}) => {
  const storeKeys = keys();
  const now = new Date();
  const id = `${now.getTime()}:${Math.random().toString(36).slice(2, 10)}`;
  const thresholds = await getThresholds();
  const countForRule = Number(
    await redis.incrBy(storeKeys.userRule(input.username, input.rule), 1)
  );
  const totalForUser = Number(
    await redis.incrBy(storeKeys.userTotal(input.username), 1)
  );
  const ruleTotal = Number(await redis.incrBy(storeKeys.ruleTotal(input.rule), 1));
  const recommendation = getRecommendation(countForRule, input.severity, thresholds);
  const modName =
    (await reddit.getCurrentUsername().catch(() => undefined)) ||
    context.username ||
    'unknown-mod';

  const record: ViolationRecord = {
    id,
    subredditName: context.subredditName,
    username: input.username,
    rule: input.rule,
    ruleLabel: input.ruleLabel,
    severity: input.severity,
    note: input.note,
    targetId: input.targetId,
    targetType: input.targetType,
    targetTitle: input.targetTitle,
    targetPermalink: input.targetPermalink,
    modName,
    countForRule,
    totalForUser,
    recommendation,
    confirmedAction: input.confirmedAction,
    actionOutcome: 'Logged only',
    createdAt: now.toISOString(),
  };

  await Promise.all([
    redis.incrBy(storeKeys.total, 1),
    redis.set(storeKeys.record(id), JSON.stringify(record)),
    redis.zAdd(storeKeys.recent, { member: id, score: now.getTime() }),
    redis.zAdd(storeKeys.users, { member: input.username, score: totalForUser }),
    redis.zAdd(storeKeys.rules, {
      member: `${input.rule}|${input.ruleLabel}`,
      score: ruleTotal,
    }),
  ]);

  return record;
};

export const updateViolationActionOutcome = async (
  record: ViolationRecord,
  actionOutcome: string
) => {
  const updated = { ...record, actionOutcome };
  await redis.set(keys().record(record.id), JSON.stringify(updated));
  return updated;
};

const parseRecord = (value: string | null | undefined) => {
  if (!value) return undefined;
  try {
    return JSON.parse(value) as ViolationRecord;
  } catch {
    return undefined;
  }
};

const getRecentViolations = async () => {
  const storeKeys = keys();
  const ids = ((await redis.zRange(storeKeys.recent, 0, 19, {
    by: 'rank',
    reverse: true,
  })) ?? []) as unknown as string[];

  if (ids.length === 0) return [];

  const records = ((await redis.mGet(ids.map((id) => storeKeys.record(id)))) ??
    []) as unknown as Array<string | null>;

  return records
    .map(parseRecord)
    .filter((record): record is ViolationRecord => Boolean(record));
};

const getTopUsers = async () => {
  const storeKeys = keys();
  const usernames = ((await redis.zRange(storeKeys.users, 0, 9, {
    by: 'rank',
    reverse: true,
  })) ?? []) as unknown as string[];

  return await Promise.all(
    usernames.map(async (username) => ({
      username,
      count: Number((await redis.zScore(storeKeys.users, username)) ?? 0),
    }))
  );
};

const getTopRules = async () => {
  const storeKeys = keys();
  const rules = ((await redis.zRange(storeKeys.rules, 0, 9, {
    by: 'rank',
    reverse: true,
  })) ?? []) as unknown as string[];

  return await Promise.all(
    rules.map(async (member) => {
      const [rulePart, ...labelParts] = member.split('|');
      const rule = rulePart || 'rule';
      return {
        rule,
        label: labelParts.join('|') || rule,
        count: Number((await redis.zScore(storeKeys.rules, member)) ?? 0),
      };
    })
  );
};

export const getDashboardData = async (): Promise<DashboardData> => {
  const storeKeys = keys();
  const [rules, thresholds, recent, topUsers, topRules] = await Promise.all([
    getConfiguredRules(),
    getThresholds(),
    getRecentViolations(),
    getTopUsers(),
    getTopRules(),
  ]);

  const [violations, users, ruleCount, username] = await Promise.all([
    redis.get(storeKeys.total),
    redis.zCard(storeKeys.users),
    redis.zCard(storeKeys.rules),
    reddit.getCurrentUsername().catch(() => undefined),
  ]);

  return {
    subredditName: context.subredditName,
    username: username || context.username || 'moderator',
    generatedAt: new Date().toISOString(),
    rules,
    thresholds,
    totals: {
      violations: Number(violations ?? 0),
      users: Number(users ?? 0),
      rules: Number(ruleCount ?? 0),
    },
    recent,
    topUsers,
    topRules,
  };
};


