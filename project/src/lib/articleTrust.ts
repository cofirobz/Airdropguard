export type VerificationStatus = 'ai_assisted_draft' | 'human_reviewed' | 'verified_airdropguard';
export type PublicationStatus = 'draft' | 'scheduled' | 'published';

export type ArticleSources = {
  officialDocsUrl?: string | null;
  githubUrl?: string | null;
  officialWebsiteUrl?: string | null;
  officialXUrl?: string | null;
  officialBlogUrl?: string | null;
};

export type ArticleTrustProfile = {
  articleKey: string;
  title: string;
  urlPath: string;
  publicationStatus: PublicationStatus;
  verificationStatus: VerificationStatus;
  reviewedBy: string;
  reviewedAt: string | null;
  lastUpdatedAt: string | null;
  estimatedReadMinutes: number;
  sources: ArticleSources;
};

export type ArticleReviewChecklist = {
  factsChecked: boolean;
  sourcesVerified: boolean;
  linksTested: boolean;
  scamGuidanceReviewed: boolean;
  securityAdviceReviewed: boolean;
  grammarChecked: boolean;
  internalReviewNotes: string;
};

export const DEFAULT_REVIEWER = 'AirdropGuard Team';
const DEFAULT_REVIEW_DATE = '2026-06-20T00:00:00.000Z';

export const DEFAULT_ARTICLE_TRUST_PROFILES: ArticleTrustProfile[] = [
  {
    articleKey: 'verify-crypto-airdrops-safely-2026',
    title: 'How to Verify Crypto Airdrops Safely in 2026',
    urlPath: '/articles/how-to-verify-crypto-airdrops-safely-2026',
    publicationStatus: 'published',
    verificationStatus: 'verified_airdropguard',
    reviewedBy: DEFAULT_REVIEWER,
    reviewedAt: DEFAULT_REVIEW_DATE,
    lastUpdatedAt: DEFAULT_REVIEW_DATE,
    estimatedReadMinutes: 11,
    sources: {
      officialDocsUrl: 'https://ethereum.org/en/security/',
      githubUrl: null,
      officialWebsiteUrl: null,
      officialXUrl: null,
      officialBlogUrl: null,
    },
  },
  {
    articleKey: 'best-ai-airdrop-scanner-tools',
    title: 'Best AI Airdrop Scanner Tools',
    urlPath: '/articles/best-ai-airdrop-scanner-tools',
    publicationStatus: 'published',
    verificationStatus: 'verified_airdropguard',
    reviewedBy: DEFAULT_REVIEWER,
    reviewedAt: DEFAULT_REVIEW_DATE,
    lastUpdatedAt: DEFAULT_REVIEW_DATE,
    estimatedReadMinutes: 10,
    sources: {
      officialDocsUrl: null,
      githubUrl: null,
      officialWebsiteUrl: null,
      officialXUrl: null,
      officialBlogUrl: null,
    },
  },
  {
    articleKey: 'crypto-airdrop-scam-detection-guide',
    title: 'Crypto Airdrop Scam Detection Guide',
    urlPath: '/articles/crypto-airdrop-scam-detection-guide',
    publicationStatus: 'published',
    verificationStatus: 'verified_airdropguard',
    reviewedBy: DEFAULT_REVIEWER,
    reviewedAt: DEFAULT_REVIEW_DATE,
    lastUpdatedAt: DEFAULT_REVIEW_DATE,
    estimatedReadMinutes: 12,
    sources: {
      officialDocsUrl: 'https://ethereum.org/en/security/',
      githubUrl: null,
      officialWebsiteUrl: null,
      officialXUrl: null,
      officialBlogUrl: null,
    },
  },
  {
    articleKey: 'layer-2-airdrops-2026',
    title: 'Ethereum Layer 2 Airdrops in 2026: Security, ROI and Risk Framework',
    urlPath: '/articles/layer-2-airdrops-2026',
    publicationStatus: 'published',
    verificationStatus: 'verified_airdropguard',
    reviewedBy: DEFAULT_REVIEWER,
    reviewedAt: DEFAULT_REVIEW_DATE,
    lastUpdatedAt: DEFAULT_REVIEW_DATE,
    estimatedReadMinutes: 16,
    sources: {
      officialDocsUrl: 'https://ethereum.org/en/layer-2/',
      githubUrl: null,
      officialWebsiteUrl: null,
      officialXUrl: null,
      officialBlogUrl: null,
    },
  },
];

export const DEFAULT_ARTICLE_CHECKLIST: ArticleReviewChecklist = {
  factsChecked: false,
  sourcesVerified: false,
  linksTested: false,
  scamGuidanceReviewed: false,
  securityAdviceReviewed: false,
  grammarChecked: false,
  internalReviewNotes: '',
};

export function verificationStatusLabel(status: VerificationStatus): string {
  if (status === 'verified_airdropguard') return 'Verified by AirdropGuard';
  if (status === 'human_reviewed') return 'Human Reviewed';
  return 'AI-Assisted Draft';
}

export function verificationStatusTone(status: VerificationStatus): string {
  if (status === 'verified_airdropguard') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
  if (status === 'human_reviewed') return 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200';
  return 'border-amber-500/30 bg-amber-500/10 text-amber-200';
}

// AirdropGuard's own domain/handles must never be presentable as an
// "Official Source" — that panel exists to show independent, external
// verification, and self-citation defeats its purpose. Compare on
// normalized hostname (+ first path segment, for handle-style links like
// an X profile) rather than string-matching the raw URL, so this can't be
// bypassed by case, a trailing slash, a trailing DNS-root ".", a missing
// scheme, a protocol-relative "//" form, a subdomain, or a link to a
// specific post under the account — and so it can't accidentally reject
// an unrelated domain that merely contains these strings as a substring
// (e.g. "evilairdropguard.com" or "airdropguard.com.evil.com").
const SELF_REFERENTIAL_X_HANDLE = 'dropguardai';

// Used as the base for URL resolution so a protocol-relative ("//host") or
// scheme-less ("host") href still resolves to its intended hostname
// instead of throwing or silently inheriting an unrelated base. If
// resolution against this base leaves the hostname unchanged, the href
// had no scheme and didn't start with "//", so it's retried as if
// "https://" had been prepended.
const GUARD_BASE_HOSTNAME = 'sourcelinks-guard-base.invalid';
const GUARD_BASE = `https://${GUARD_BASE_HOSTNAME}`;

function resolveSourceUrl(href: string): URL | null {
  try {
    const direct = new URL(href, GUARD_BASE);
    if (direct.hostname !== GUARD_BASE_HOSTNAME) return direct;
  } catch {
    // fall through to the bare-domain retry below
  }

  try {
    return new URL(`https://${href.replace(/^\/+/, '')}`);
  } catch {
    return null;
  }
}

function isSelfReferentialSource(href: string): boolean {
  const url = resolveSourceUrl(href);
  if (!url) return false;

  const hostname = url.hostname.toLowerCase().replace(/\.+$/, '');

  if (hostname === 'airdropguard.com' || hostname.endsWith('.airdropguard.com')) return true;

  if (hostname === 'x.com' || hostname === 'twitter.com') {
    const firstSegment = (url.pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
    if (firstSegment === SELF_REFERENTIAL_X_HANDLE) return true;
  }

  return false;
}

export function sourceLinks(profile: ArticleTrustProfile) {
  const links = [
    { label: 'Official Documentation', href: profile.sources.officialDocsUrl },
    { label: 'GitHub', href: profile.sources.githubUrl },
    { label: 'Official Website', href: profile.sources.officialWebsiteUrl },
    { label: 'Official X Account', href: profile.sources.officialXUrl },
    { label: 'Official Blog', href: profile.sources.officialBlogUrl },
  ].filter((link) => Boolean(link.href) && !isSelfReferentialSource(link.href as string));

  return links as Array<{ label: string; href: string }>;
}

export function estimateReadMinutesFromBlocks(blocks: Array<{ text: string }>, fallback = 10): number {
  const words = blocks
    .map((block) => (block.text || '').trim())
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;

  if (!words) return fallback;
  return Math.max(1, Math.round(words / 220));
}

export function formatCompactDate(value: string | null): string {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function mergeArticleProfiles(
  base: ArticleTrustProfile[],
  remote: Partial<ArticleTrustProfile>[]
): ArticleTrustProfile[] {
  const map = new Map(base.map((item) => [item.articleKey, item]));

  remote.forEach((item) => {
    if (!item.articleKey) return;
    const existing = map.get(item.articleKey);
    if (!existing) return;

    map.set(item.articleKey, {
      ...existing,
      ...item,
      sources: {
        ...existing.sources,
        ...(item.sources || {}),
      },
    });
  });

  return Array.from(map.values());
}

export function findArticleProfile(articleKey: string, profiles: ArticleTrustProfile[]): ArticleTrustProfile {
  return profiles.find((item) => item.articleKey === articleKey) || DEFAULT_ARTICLE_TRUST_PROFILES[0];
}
