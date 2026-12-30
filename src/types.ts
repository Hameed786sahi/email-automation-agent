export const ALL_INDUSTRIES = [
  'Artificial Intelligence and Software',
  'Electrical and Electronics',
  'Mechanical Engineering',
  'Civil Engineering and Construction',
  'Agriculture and AgriTech',
  'Robotics and Automation',
  'Healthcare and Biotechnology',
  'Renewable Energy',
  'Space and Aerospace',
  'Automotive',
  'Science and Research',
  'Other emerging industries',
] as const;

export type Industry = (typeof ALL_INDUSTRIES)[number];

export type ResearchDateRange = '7d' | '14d' | '30d' | '90d';

export interface Innovation {
  id: string;
  rank: number;
  title: string;
  industry: string;
  sourceName: string;
  sourceUrl: string;
  verifiedCitation: boolean;
  publishedDate: string;
  description: string;
  whatMakesItInnovative: string;
  realWorldApplications: string[];
  potentialImpact: string;
  advantages: string[];
  limitations: string[];
}

export interface GroundingCitation {
  url: string;
  title?: string;
}

export interface NewsletterSection {
  industry: string;
  items: Array<{
    innovationId: string;
    title: string;
    sourceName: string;
    sourceUrl: string;
    publishedDate: string;
    summary: string;
    practicalApplications: string;
    whyItMatters: string;
  }>;
}

export interface GeneratedNewsletter {
  id: string;
  issueNumber: number;
  subject: string;
  preheader: string;
  dateLabel: string;
  introduction: string;
  topInnovation: {
    innovationId: string;
    title: string;
    industry: string;
    sourceName: string;
    sourceUrl: string;
    publishedDate: string;
    headlineTakeaway: string;
    explanation: string;
    practicalApplications: string;
    whyItMatters: string;
  };
  sections: NewsletterSection[];
  closingMessage: string;
  selectedInnovationIds: string[];
  selectedCount: number;
  htmlTemplate: string;
  plainTextTemplate: string;
  createdAt: string;
}

export interface Subscriber {
  id: string;
  name: string;
  email: string;
  industries: string[];
  active: boolean;
  createdAt: string;
}

export interface DeliveryRecord {
  id: string;
  campaignId: string;
  newsletterSubject: string;
  recipientEmail: string;
  recipientName: string;
  status: 'sent' | 'failed' | 'skipped';
  messageId?: string;
  error?: string;
  isTest?: boolean;
  timestamp: string;
}

export interface AppSettings {
  preferredIndustries: string[];
  targetDiscoveries: number;
  maxNewsletterItems: number;
  dateRange: ResearchDateRange;
  senderDisplayName: string;
}

export interface ExecutionReport {
  runId: string;
  campaignId?: string;
  newsletterSubject?: string;
  discoveredCount: number;
  selectedCount: number;
  eligibleSubscribers: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  startedAt: string;
  finishedAt: string;
  status: 'completed' | 'partial' | 'no-subscribers' | 'failed';
  errorMessage?: string;
}

export type DashboardTab =
  | 'overview'
  | 'explorer'
  | 'subscribers'
  | 'preview'
  | 'history'
  | 'settings';
