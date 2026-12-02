/** Liam’s client registration brief (Oct 2026 PDF) + Typeform “What brought you here”. */

// Step 4 form. Moved from Typeform to Tally on 1 Dec 2026 (Typeform free plan ran out of responses);
// the names are kept so the rest of the sign-up code is unchanged.
export const CLIENT_TYPEFORM_URL = "https://tally.so/r/2jNPlp";
/** Tally form id, embedded at https://tally.so/embed/{id}. */
export const CLIENT_TYPEFORM_EMBED_ID = "2jNPlp";

export const CONTENT_NEED_OPTIONS = [
  "Blog posts",
  "Articles",
  "AEO",
  "Multilingual content",
  "Website content",
  "Press releases",
  "Technical articles",
  "Thought leadership",
] as const;

export const INDUSTRY_OPTIONS = [
  "iGaming",
  "Crypto and fintech",
  "Insurance",
  "Medical",
  "Legal",
  "Other",
] as const;

export const CONTENT_SOURCE_OPTIONS = [
  "AI tools",
  "Freelancers",
  "A content marketplace",
  "In-house writers",
  "Other",
] as const;

export type ClientOnboardingAnswers = {
  agencyName?: string;
  contentNeeds?: string[];
  industries?: string[];
  contentSource?: string;
  typeformCompleted?: boolean;
  skippedAgency?: boolean;
};
