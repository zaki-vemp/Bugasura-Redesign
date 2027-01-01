import type {
  BugasuraAttachment,
  BugasuraComment,
  BugasuraFolder,
  BugasuraIssue,
  BugasuraProject,
  BugasuraRequirement,
  BugasuraSprint,
  BugasuraTeam,
  BugasuraUser,
} from '../types/bugasura';

export const SAMPLE_USERS: BugasuraUser[] = [
  {
    user_id: 101,
    name: 'Aarav Mehta',
    first_name: 'Aarav',
    last_name: 'Mehta',
    email_id: 'aarav@acme.dev',
    is_owner: 1,
  },
  {
    user_id: 102,
    name: 'Priya Nair',
    first_name: 'Priya',
    last_name: 'Nair',
    email_id: 'priya@acme.dev',
    is_admin: 1,
  },
  {
    user_id: 103,
    name: 'Liam Chen',
    first_name: 'Liam',
    last_name: 'Chen',
    email_id: 'liam@acme.dev',
  },
  {
    user_id: 104,
    name: 'Sofia Alvarez',
    first_name: 'Sofia',
    last_name: 'Alvarez',
    email_id: 'sofia@acme.dev',
  },
];

export const SAMPLE_CURRENT_USER = SAMPLE_USERS[0];

export const SAMPLE_TEAMS: BugasuraTeam[] = [
  { team_id: 500, team_name: 'Acme Engineering' },
];

export const SAMPLE_PROJECTS: BugasuraProject[] = [
  { project_id: 700, project_name: 'Checkout Web & Mobile', issue_prefix: 'CHK', team_id: 500 },
  { project_id: 701, project_name: 'Core Platform API', issue_prefix: 'API', team_id: 500 },
];

export const SAMPLE_SPRINTS: BugasuraSprint[] = [
  {
    sprint_id: 901,
    sprint_name: 'Sprint 14 · Mobile Checkout',
    sprint_status: 'IN PROGRESS',
    start_date: '2026-12-18',
    end_date: '2027-01-01',
    project_id: 700,
  },
  {
    sprint_id: 902,
    sprint_name: 'Sprint 15 · Payments Hardening',
    sprint_status: 'SCHEDULED',
    start_date: '2027-01-02',
    end_date: '2027-01-16',
    project_id: 700,
  },
];

export const SAMPLE_ISSUES: BugasuraIssue[] = [
  {
    issue_key: 1001,
    issue_id: 'CHK-101',
    summary: 'Apple Pay sheet flickers when switching shipping address on iOS Safari',
    description:
      'Steps to reproduce:\n1. Open Checkout on iOS 18.\n2. Tap Apple Pay and switch shipping address.\n\nExpected: Smooth sheet update.\nActual: Brief white flash before totals recompute.',
    status: 'New',
    severity: 'HIGH',
    issue_type: 'BUG',
    sprint_id: 901,
    sprint_name: 'Sprint 14 · Mobile Checkout',
    tags: 'Checkout, iOS, Safari',
    assignees: [SAMPLE_USERS[0], SAMPLE_USERS[1]],
    creator_name: 'Priya Nair',
    created_date: '2026-12-27T10:15:00Z',
    last_modified_date: '2026-12-29T14:22:00Z',
    device_name: 'iPhone 15 Pro',
    os_name: 'iOS 18.2',
    browser_name: 'Safari',
  },
  {
    issue_key: 1002,
    issue_id: 'CHK-102',
    summary: 'Retry webhook signature check after clock skew > 2 minutes',
    description:
      'Ensure payment webhooks validate timestamp window cleanly and return structured error telemetry.',
    status: 'In Progress',
    severity: 'CRITICAL',
    issue_type: 'BUG',
    sprint_id: 901,
    sprint_name: 'Sprint 14 · Mobile Checkout',
    tags: 'Payments, Security',
    assignees: [SAMPLE_USERS[2]],
    creator_name: 'Aarav Mehta',
    created_date: '2026-12-26T08:40:00Z',
    last_modified_date: '2026-12-30T09:05:00Z',
  },
  {
    issue_key: 1003,
    issue_id: 'CHK-103',
    summary: 'Add coupon code auto-trim for trailing spaces pasted from email',
    description:
      'Customers pasting promo codes from Gmail often include a trailing space which triggers invalid-code validation.',
    status: 'In Progress',
    severity: 'MEDIUM',
    issue_type: 'ENHANCEMENT',
    sprint_id: 901,
    sprint_name: 'Sprint 14 · Mobile Checkout',
    tags: 'Promo, UX',
    assignees: [SAMPLE_USERS[0]],
    creator_name: 'Sofia Alvarez',
    created_date: '2026-12-25T16:12:00Z',
  },
  {
    issue_key: 1004,
    issue_id: 'CHK-104',
    summary: 'Receipt PDF export drops currency symbol for INR orders',
    description: 'Switched PDF font bundle to Noto Sans so ₹ renders consistently across mobile viewers.',
    status: 'Fixed',
    severity: 'LOW',
    issue_type: 'TASK',
    sprint_id: 901,
    sprint_name: 'Sprint 14 · Mobile Checkout',
    tags: 'Billing, PDF',
    assignees: [SAMPLE_USERS[3]],
    creator_name: 'Liam Chen',
    created_date: '2026-12-22T11:30:00Z',
  },
  {
    issue_key: 1005,
    issue_id: 'CHK-105',
    summary: 'Persist cart line items across offline reconnects',
    description: 'Queue cart quantity mutations locally and replay when network returns.',
    status: 'Closed',
    severity: 'MEDIUM',
    issue_type: 'STORY',
    sprint_id: 902,
    sprint_name: 'Sprint 15 · Payments Hardening',
    tags: 'Offline, Mobile',
    assignees: [],
    creator_name: 'Priya Nair',
    created_date: '2026-12-20T09:00:00Z',
  },
];

export const SAMPLE_ISSUE_COMMENTS: Record<number, BugasuraComment[]> = {
  1001: [
    {
      comment_id: 3001,
      comment: 'Reproduced on iPhone 15 Pro (iOS 18.2). Attaching screen recording shortly.',
      creator_name: 'Priya Nair',
      created_date: '2026-12-28T11:10:00Z',
      is_public_comment: 1,
    },
    {
      comment_id: 3002,
      comment: 'Looks like the shipping total recalculation unmounts the sheet container briefly.',
      creator_name: 'Aarav Mehta',
      created_date: '2026-12-29T15:02:00Z',
      is_public_comment: 1,
    },
  ],
};

export const SAMPLE_ATTACHMENTS: Record<number, BugasuraAttachment[]> = {
  1001: [
    {
      attachment_id: 4001,
      file_name: 'checkout_screen_capture.png',
      file_url: 'https://placehold.co/800x480/0C66E4/FFFFFF/png?text=Checkout+Screen+Capture',
      mime_type: 'image/png',
    },
  ],
};

export const SAMPLE_FOLDERS: BugasuraFolder[] = [
  { folder_id: 801, folder_name: 'Checkout & Payments' },
  { folder_id: 802, folder_name: 'Mobile App Experience' },
];

export const SAMPLE_REQUIREMENTS: BugasuraRequirement[] = [
  {
    requirement_id: 601,
    title: 'One-tap express checkout on iOS & Android',
    details:
      'Support Apple Pay and Google Pay with address pre-fill, instant tax estimation, and resilient retry handling on flaky mobile networks.',
    folder_id: 801,
    priority: 'P0',
    severity: 'HIGH',
    tags: 'Mobile, Payments',
    creator_name: 'Aarav Mehta',
    last_modified: '2026-12-29T12:00:00Z',
    app_id: 700,
  },
  {
    requirement_id: 602,
    title: 'Offline-resilient issue triage queue',
    details:
      'Allow QA engineers to review issues and inspect cached details even when transitioning between Wi-Fi and cellular.',
    folder_id: 802,
    priority: 'P1',
    severity: 'MEDIUM',
    tags: 'Offline, QA',
    creator_name: 'Priya Nair',
    last_modified: '2026-12-28T09:30:00Z',
    app_id: 700,
  },
];

export const SAMPLE_REQUIREMENT_COMMENTS: Record<number, BugasuraComment[]> = {
  601: [
    {
      comment_id: 5001,
      comment: 'Confirmed with design that Apple Pay should be the primary button on iOS devices.',
      creator_name: 'Sofia Alvarez',
      created_dt: '2026-12-29T13:20:00Z',
      parent_comment_id: null,
    },
    {
      comment_id: 5002,
      comment: 'Sounds good — adding fallback to card sheet when Apple Pay is not enrolled.',
      creator_name: 'Aarav Mehta',
      created_dt: '2026-12-29T14:05:00Z',
      parent_comment_id: 5001,
    },
  ],
};
