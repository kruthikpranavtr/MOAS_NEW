/**
 * One honest way to compare skills, used by the server and the pages:
 * score = required skills the person has / all required skills.
 */
const ALIASES: Record<string, string> = {
  "react.js": "react", reactjs: "react", "node.js": "node", nodejs: "node", "next.js": "next", nextjs: "next",
  postgres: "postgresql", js: "javascript", ts: "typescript", k8s: "kubernetes", golang: "go", ml: "machine learning",
  "scikit-learn": "sklearn", "tailwind css": "tailwind", tailwindcss: "tailwind", "rest apis": "rest api", rest: "rest api",
};

function normal(skill: string): string {
  const s = String(skill || "").toLowerCase().replace(/\s+/g, " ").trim();
  return ALIASES[s] || s;
}

/** Tags are the short skill names; requirements are often full sentences. */
export function jobSkills(job?: { tags?: string[]; requirements?: string[] } | null): string[] {
  return job?.tags?.length ? job.tags : job?.requirements || [];
}

export interface SkillMatch {
  matchedSkills: string[];
  missingSkills: string[];
  /** 0-100, or null when the job lists no skills to compare with */
  matchScore: number | null;
}

export function matchSkills(candidateSkills: string[] = [], requiredSkills: string[] = []): SkillMatch {
  const have = new Set((candidateSkills || []).map(normal).filter(Boolean));
  const required = [...new Map((requiredSkills || []).filter((r) => normal(r)).map((r) => [normal(r), r])).entries()];
  const has = (r: string) => have.has(r) || r.split(/\s*(?:\/|,| or )\s*/).some((part) => have.has(normal(part)));
  const matchedSkills = required.filter(([key]) => has(key)).map(([, name]) => name);
  const missingSkills = required.filter(([key]) => !has(key)).map(([, name]) => name);
  return { matchedSkills, missingSkills, matchScore: required.length ? Math.round((matchedSkills.length / required.length) * 100) : null };
}

export function fitLabel(score: number | null | undefined): string {
  if (score === null || score === undefined) return "Not enough data";
  if (score >= 80) return "Strong match";
  if (score >= 50) return "Partial match";
  return "Low match";
}
