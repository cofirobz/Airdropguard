import { isScamAlertListing } from './utils.ts';
import type { Airdrop } from './types.ts';

export const SEO_SITE_NAME = 'AirdropGuard';
export const SEO_SITE_URL = 'https://airdropguard.com';

export function canonicalFromPath(path: string): string {
  if (!path || path === '/') return `${SEO_SITE_URL}/`;
  return `${SEO_SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export function homeSeoTitle(): string {
  return 'AirdropGuard | AI Crypto Airdrop Scanner & Scam Protection';
}

export function airdropSeoTitle(projectName: string): string {
  return `${projectName} Airdrop Review, Trust Score & Safety Analysis | AirdropGuard`;
}

export function speculativeSeoTitle(tokenName: string): string {
  return `${tokenName} Token Overview & Speculative Analysis | AirdropGuard`;
}

export function scamAlertSeoTitle(projectName: string): string {
  return `${projectName} Scam Alert | AirdropGuard`;
}

// Pure, framework-agnostic SEO data for an individual airdrop listing page
// (/airdrop/:slug). Extracted from AirdropDetailPage.tsx so this exact
// logic can be shared by React today and, eventually, a build-time
// prerender step or a Cloudflare Pages Function (Critical #5, Finding 1,
// Phase 2/3) without becoming a second, independently-maintained copy.
//
// No React, no DOM, no Supabase client, no network access — deterministic
// for identical input. Scam-state is derived via the shared
// isScamAlertListing() helper (never re-implemented here), consistent
// with the Critical #2/#3 normalization and the Stage A noindex fix.
export type AirdropSeoInput = Pick<
  Airdrop,
  | 'slug'
  | 'name'
  | 'ticker'
  | 'logo_url'
  | 'blockchain'
  | 'ai_summary'
  | 'category'
  | 'listing_state'
  | 'human_verified'
  | 'opportunity_type'
>;

export function getAirdropSeoDescription(
  airdrop: AirdropSeoInput,
  opts: { isSpeculativeToken: boolean },
): string {
  const aiSummary = String(airdrop.ai_summary ?? '').trim();
  if (aiSummary) return aiSummary;
  if (isScamAlertListing(airdrop)) {
    return `Learn why ${airdrop.name} is flagged, common scam indicators, rug pull risks and how to stay safe.`;
  }
  if (opts.isSpeculativeToken) {
    return `Research speculative crypto tokens with AI analysis, funding context, ecosystem signals and risk indicators for ${airdrop.name}.`;
  }
  return `AI-powered security review of the ${airdrop.name} airdrop. View trust score, estimated rewards, eligibility, funding, tasks, wallet safety checks and human verification.`;
}

export function getAirdropSchema(
  airdrop: AirdropSeoInput,
  opts: { isSpeculativeToken: boolean; description: string },
): object {
  const pageUrl = canonicalFromPath(`/airdrop/${airdrop.slug}`);
  const isScamAlert = isScamAlertListing(airdrop);

  const breadcrumbSection = isScamAlert
    ? { name: 'Scam Alerts', item: `${SEO_SITE_URL}/scam-alerts` }
    : opts.isSpeculativeToken
      ? { name: 'Speculative Tokens', item: `${SEO_SITE_URL}/#speculative-tokens` }
      : { name: 'Airdrops', item: `${SEO_SITE_URL}/` };

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': `${pageUrl}#article`,
        headline: opts.isSpeculativeToken ? `${airdrop.name} Token Risk Guide` : `${airdrop.name} Airdrop Guide`,
        description: opts.description,
        url: pageUrl,
        image: airdrop.logo_url || `${SEO_SITE_URL}/airdrop_guards.png`,
        author: {
          '@type': 'Organization',
          name: SEO_SITE_NAME,
          url: SEO_SITE_URL,
        },
        publisher: {
          '@type': 'Organization',
          name: SEO_SITE_NAME,
          logo: {
            '@type': 'ImageObject',
            url: `${SEO_SITE_URL}/airdrop_guards.png`,
          },
        },
        mainEntityOfPage: pageUrl,
        articleSection: opts.isSpeculativeToken ? 'Speculative Tokens' : 'Crypto Airdrops',
        keywords: [
          airdrop.name,
          airdrop.ticker,
          'crypto airdrop',
          'airdrop guide',
          'airdrop safety',
          ...(airdrop.blockchain || []),
        ].filter(Boolean),
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${pageUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Home',
            item: `${SEO_SITE_URL}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: breadcrumbSection.name,
            item: breadcrumbSection.item,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: airdrop.name,
            item: pageUrl,
          },
        ],
      },
    ],
  };
}
