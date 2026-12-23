import { fitLabel, jobSkills, matchSkills } from "../src/lib/skillMatch.js";
import { GoogleGenAI } from "@google/genai";

export interface JobDocument {
  id: string;
  title: string;
  company: string;
  location: string;
  salaryText: string;
  description: string;
  requirements?: string[];
  tags: string[];
  workMode?: string;
  experience?: string;
}

export interface RetrievedChunk {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  location: string;
  salaryText: string;
  similarityScore: number;
  matchedKeywords: string[];
  citationSnippet: string;
}

export interface RAGSearchResponse {
  success: boolean;
  query: string;
  groundedAnswer: string;
  retrievedJobs: RetrievedChunk[];
  source: string;
}

export interface RAGMatchResponse {
  success: boolean;
  jobId: string;
  jobTitle: string;
  company: string;
  matchScore: number | null;
  groundedSummary: string;
  verifiedStrengths: Array<{
    strength: string;
    citedJobRequirement: string;
    candidateEvidence: string;
  }>;
  criticalSkillGaps: Array<{
    skill: string;
    importance: "High" | "Medium" | "Low";
    recommendation: string;
  }>;
  tailoredApplicationPitch: string;
  source: string;
}

// Tokenize text into normalized keywords
function tokenize(text: string): string[] {
  const stopWords = new Set([
    "the", "and", "a", "an", "in", "on", "at", "to", "for", "of", "with", "is",
    "are", "was", "were", "by", "from", "as", "be", "this", "that", "it", "or",
    "you", "your", "we", "our", "all", "any", "can", "has", "have", "will", "i",
    "need", "want", "looking", "find", "jobs", "job", "developer", "engineer"
  ]);

  return text
    .toLowerCase()
    .replace(/[^\w\s+#.-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !stopWords.has(w));
}

// Compute BM25/TF-IDF similarity score between query tokens and a job document
export function scoreDocumentSimilarity(queryTokens: string[], job: JobDocument): {
  score: number;
  matchedKeywords: string[];
  snippet: string;
} {
  const fullContent = [
    job.title,
    job.company,
    job.location,
    job.workMode || "",
    job.experience || "",
    job.tags.join(" "),
    (job.requirements || []).join(" "),
    job.description.slice(0, 300),
  ].join(" ");

  const docTokens = tokenize(fullContent);
  const docTokenSet = new Set(docTokens);
  const matchedKeywords: string[] = [];
  let rawScore = 0;

  for (const token of queryTokens) {
    // Title matches carry 4x weight
    if (job.title.toLowerCase().includes(token)) {
      rawScore += 4;
      if (!matchedKeywords.includes(token)) matchedKeywords.push(token);
    }
    // Tag matches carry 3x weight
    if (job.tags.some((t) => t.toLowerCase().includes(token))) {
      rawScore += 3;
      if (!matchedKeywords.includes(token)) matchedKeywords.push(token);
    }
    // Location match carries 2.5x weight
    if (job.location.toLowerCase().includes(token) || (job.workMode && job.workMode.toLowerCase().includes(token))) {
      rawScore += 2.5;
      if (!matchedKeywords.includes(token)) matchedKeywords.push(token);
    }
    // Requirement match carries 2x weight
    if ((job.requirements || []).some((r) => r.toLowerCase().includes(token))) {
      rawScore += 2;
      if (!matchedKeywords.includes(token)) matchedKeywords.push(token);
    }
    // General token match
    if (docTokenSet.has(token)) {
      rawScore += 1;
      if (!matchedKeywords.includes(token)) matchedKeywords.push(token);
    }
  }

  // Normalization to 0-100 percentage
  const maxPossible = Math.max(1, queryTokens.length * 4);
  const normalizedScore = Math.min(100, Math.round((rawScore / maxPossible) * 100));

  // Generate citation snippet
  const snippet = `${job.title} at ${job.company} (${job.location}, ${job.workMode || "Hybrid"}): ${job.description.slice(0, 140)}... Tech: ${job.tags.slice(0, 4).join(", ")}`;

  return {
    score: normalizedScore,
    matchedKeywords,
    snippet,
  };
}

// RAG: Retrieve Top Matching Job Documents from Knowledge Base
export function retrieveTopJobChunks(query: string, jobs: JobDocument[], topK: number = 4): RetrievedChunk[] {
  const queryTokens = tokenize(query);

  const scored = jobs.map((job) => {
    const { score, matchedKeywords, snippet } = scoreDocumentSimilarity(queryTokens, job);
    return {
      id: `chunk-${job.id}`,
      jobId: job.id,
      jobTitle: job.title,
      company: job.company,
      location: job.location,
      salaryText: job.salaryText,
      similarityScore: score,
      matchedKeywords,
      citationSnippet: snippet,
    };
  });

  // Sort descending by similarity score
  scored.sort((a, b) => b.similarityScore - a.similarityScore);
  return scored.filter((c) => c.matchedKeywords.length > 0).slice(0, topK);
}

// RAG Search Handler (Retrieval-Augmented Generation)
export async function handleRAGSearch(
  query: string,
  jobs: JobDocument[],
  aiClient: GoogleGenAI | null,
  language: string = "en"
): Promise<RAGSearchResponse> {
  const retrievedChunks = retrieveTopJobChunks(query, jobs, 4);

  if (retrievedChunks.length === 0) {
    return { success: true, query, groundedAnswer: `No job on MOAS matches "${query}". Try a skill, job title or city.`, retrievedJobs: [], source: "moas-search" };
  }

  if (!aiClient) {
    // Grounded deterministic RAG fallback response
    const topPicks = retrievedChunks
      .slice(0, 3)
      .map(
        (c, idx) =>
          `${idx + 1}. **${c.jobTitle}** at **${c.company}** (${c.location} • ${c.salaryText})\n   • *Relevance Score*: ${c.similarityScore}%\n   • *Matched Keywords*: ${c.matchedKeywords.length ? c.matchedKeywords.join(", ") : "Skills Alignment"}\n   • *Citation*: "${c.citationSnippet}"`
      )
      .join("\n\n");

    return {
      success: true,
      query,
      groundedAnswer: `Based on your query **"${query}"**, these are the closest of the jobs listed on MOAS:\n\n${topPicks}`,
      retrievedJobs: retrievedChunks,
      source: "moas-rag-engine",
    };
  }

  try {
    const contextText = retrievedChunks
      .map(
        (c, i) =>
          `[Document ${i + 1}] ID: ${c.jobId} | Title: ${c.jobTitle} | Company: ${c.company} | Location: ${c.location} | Comp: ${c.salaryText} | MatchScore: ${c.similarityScore}% | Snippet: ${c.citationSnippet}`
      )
      .join("\n");

    const prompt = `You are the MOAS RAG (Retrieval-Augmented Generation) Career Intelligence Engine.
You have retrieved the following verified job documents from the MOAS knowledge base:

${contextText}

User Query: "${query}"
Language: ${language}

INSTRUCTIONS:
1. Provide a grounded, insightful synthesis answering the user query based ONLY on the retrieved documents.
2. For each recommendation, cite the exact company name, role title, compensation, and specific reason why it matches the query.
3. Highlight key technical requirements and interview preparation tips.
4. If language is other than English, reply fluently in the requested language while keeping company names and technical terms clear.
5. Keep the response structured with Markdown headers and bullet points.`;

    const response = await aiClient.models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt,
    });

    return {
      success: true,
      query,
      groundedAnswer: response.text || "Retrieved matching positions from the MOAS knowledge base.",
      retrievedJobs: retrievedChunks,
      source: "gemini-3.8-flash+rag",
    };
  } catch (error) {
    console.error("RAG Search LLM error:", error);
    return {
      success: true,
      query,
      groundedAnswer: `Retrieved ${retrievedChunks.length} verified positions matching "${query}" from the MOAS knowledge base.`,
      retrievedJobs: retrievedChunks,
      source: "moas-rag-resilience",
    };
  }
}

// RAG Candidate-to-Job Deep Fit Analysis
export async function handleRAGJobMatch(
  job: JobDocument,
  candidate: {
    name: string;
    role: string;
    skills: string[];
    experience: string;
    resumes?: Array<{ name: string }>;
  },
  aiClient: GoogleGenAI | null
): Promise<RAGMatchResponse> {
  const candidateSkills = candidate.skills || [];
  const jobRequirements = jobSkills(job);

  // Compare skills
  const { matchedSkills: matched, missingSkills: gaps, matchScore } = matchSkills(candidateSkills, jobRequirements);
  const total = matched.length + gaps.length;
  // Facts worked out from the two skill lists; the model only helps with wording
  const base: RAGMatchResponse = {
    success: true,
    jobId: job.id,
    jobTitle: job.title,
    company: job.company,
    matchScore,
    groundedSummary:
      matchScore === null
        ? "This job does not list any skills to compare with."
        : `${fitLabel(matchScore)}: your profile has ${matched.length} of the ${total} skills listed for ${job.title} at ${job.company}.`,
    verifiedStrengths: matched.map((s) => ({ strength: s, citedJobRequirement: `Listed in the ${job.title} requirements`, candidateEvidence: "In your profile skills" })),
    criticalSkillGaps: gaps.map((g) => ({ skill: g, importance: "Medium" as const, recommendation: `Add ${g} to your profile if you already know it, or build a small project with it.` })),
    tailoredApplicationPitch: `Dear Hiring Team at ${job.company},\n\nI am applying for the ${job.title} role.${matched.length ? ` I have worked with ${matched.slice(0, 4).join(", ")}.` : ""} [Add one or two sentences about a project that shows this.]\n\nI would welcome the chance to talk about the role.\n\nBest regards,\n${candidate.name}`,
    source: "skill-comparison",
  };

  if (!aiClient) return base;

  try {
    const prompt = `You are MOAS RAG Match Engine. Analyze candidate profile against the retrieved target job document.
Target Job:
- Title: ${job.title}
- Company: ${job.company}
- Location: ${job.location} (${job.workMode || "Hybrid"})
- Requirements: ${jobRequirements.join(", ")}
- Tech Stack: ${job.tags.join(", ")}
- Description: ${job.description}

Candidate Profile:
- Name: ${candidate.name}
- Current Title: ${candidate.role}
- Verified Skills: ${candidateSkills.join(", ")}
- Experience Level: ${candidate.experience}

The skill comparison is already done: has ${matched.join(", ") || "none"}; missing ${gaps.join(", ") || "none"}.
Use only the facts above. Do not invent experience, employers, projects or results, and do not give a score.
Return only JSON:
{"groundedSummary": "2 sentences on the fit", "tailoredApplicationPitch": "a short cover letter, with [brackets] where the person must add a real example", "gapAdvice": {"<missing skill>": "one specific way to learn or show it"}}`;

    const response = await aiClient.models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    return {
      ...base,
      groundedSummary: parsed.groundedSummary || base.groundedSummary,
      tailoredApplicationPitch: parsed.tailoredApplicationPitch || base.tailoredApplicationPitch,
      criticalSkillGaps: base.criticalSkillGaps.map((g) => ({ ...g, recommendation: parsed.gapAdvice?.[g.skill] || g.recommendation })),
      source: "skill-comparison + gemini-3.8-flash",
    };
  } catch (error) {
    console.error("RAG Job Match error:", error);
    return base;
  }
}
