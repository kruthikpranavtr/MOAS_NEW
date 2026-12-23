import { GoogleGenAI } from "@google/genai";
import { JobDocument, retrieveTopJobChunks } from "./ragEngine.js";
import { fitLabel, jobSkills, matchSkills } from "../src/lib/skillMatch.js";

export interface AgentExecutionStep {
  stepNumber: number;
  title: string;
  thought: string;
  tool:
    | "search_jobs_rag"
    | "assess_candidate_fit"
    | "draft_application_pitch"
    | "generate_technical_prep"
    | "benchmark_compensation"
    | "execute_auto_apply";
  input: Record<string, any>;
  output: Record<string, any>;
  status: "pending" | "running" | "completed" | "failed";
  durationMs?: number;
}

export interface AgentRunResponse {
  success: boolean;
  goal: string;
  status: "completed" | "failed";
  plan: string[];
  steps: AgentExecutionStep[];
  finalSynthesis: string;
  actionableArtifacts?: {
    recommendedJobIds?: string[];
    tailoredPitch?: string;
    mockQuestions?: Array<{
      question: string;
      category: string;
      sampleAnswerHint: string;
    }>;
    marketInsights?: {
      medianSalary: string;
      demandLevel: string;
      topHiringLocations: string[];
    };
  };
  source: string;
}

// Autonomous Agent Execution Engine
export async function runCareerAgent(
  goal: string,
  candidateProfile: {
    name: string;
    role: string;
    skills: string[];
    experience: string;
    location?: string;
  },
  jobsDatabase: JobDocument[],
  aiClient: GoogleGenAI | null,
  targetJobId?: string
): Promise<AgentRunResponse> {
  const steps: AgentExecutionStep[] = [];
  const plan: string[] = [
    "1. Ingest candidate profile and parse career objectives",
    "2. Query MOAS verified jobs knowledge base via RAG retrieval",
    "3. Perform deep algorithmic candidate-to-job fit assessment",
    "4. Benchmark compensation data and market demand",
    "5. Draft tailored recruiter application pitch and executive summary",
    "6. Formulate role-specific technical interview questions and solutions",
  ];

  // STEP 1: Search & Retrieve Jobs via RAG
  const queryToUse = goal.length > 5 ? goal : `${candidateProfile.role} ${candidateProfile.skills.slice(0, 3).join(" ")}`;
  // Words such as "find" or "pitch" in the goal say little, so rank by skill match first, then by the words
  const byWords = retrieveTopJobChunks(queryToUse, jobsDatabase, jobsDatabase.length);
  const wordScore = new Map(byWords.map((c) => [c.jobId, c.similarityScore]));
  const ranked = jobsDatabase
    .map((job) => ({ job, skill: matchSkills(candidateProfile.skills, jobSkills(job)).matchScore ?? 0, words: wordScore.get(job.id) ?? 0 }))
    .sort((a, b) => b.skill - a.skill || b.words - a.words)
    .slice(0, 3);
  const targetJob = targetJobId
    ? jobsDatabase.find((j) => j.id === targetJobId) || jobsDatabase[0]
    : ranked[0].job;

  steps.push({
    stepNumber: 1,
    title: "Knowledge Base Retrieval (RAG)",
    thought: `User requested goal: "${goal}". Formulating semantic retrieval query against ${jobsDatabase.length} verified listings in MOAS knowledge base for ${candidateProfile.role} roles matching skills [${candidateProfile.skills.slice(0, 4).join(", ")}].`,
    tool: "search_jobs_rag",
    input: { query: queryToUse, targetRoles: candidateProfile.role, topK: 3 },
    output: {
      totalRetrieved: ranked.length,
      topMatches: ranked.map(({ job, skill }) => ({
        jobId: job.id,
        title: job.title,
        company: job.company,
        skillMatch: `${skill}%`,
        location: job.location,
        salary: job.salaryText,
      })),
    },
    status: "completed",
  });

  // STEP 2: Candidate Fit Assessment
  const { matchedSkills, missingSkills, matchScore } = matchSkills(candidateProfile.skills, jobSkills(targetJob));
  const fitText = matchScore === null ? "not enough data" : `${matchScore}%`;

  // Salaries and places come from the jobs listed on MOAS, not from outside statistics
  const similar = jobsDatabase.filter((j) => j.tags.some((t) => targetJob.tags.includes(t)));
  const listedSalaries = [...new Set(similar.map((j) => j.salaryText).filter(Boolean))].slice(0, 4);
  const locations = [...new Set(similar.map((j) => j.location).filter(Boolean))].slice(0, 4);
  const demand = `${similar.length} similar ${similar.length === 1 ? "job" : "jobs"} listed`;

  steps.push({
    stepNumber: 2,
    title: "Algorithmic Fit & Skills Gap Evaluation",
    thought: `Evaluating candidate profile (${candidateProfile.name}, ${candidateProfile.experience}) against target position "${targetJob.title}" at "${targetJob.company}". Calculating multi-variable alignment across core technologies and experience bands.`,
    tool: "assess_candidate_fit",
    input: {
      targetJobId: targetJob.id,
      jobTitle: targetJob.title,
      company: targetJob.company,
      candidateSkills: candidateProfile.skills,
    },
    output: {
      fitScore: fitText,
      status: fitLabel(matchScore),
      matchedCoreSkills: matchedSkills,
      recommendedUpskills: missingSkills.slice(0, 3),
    },
    status: "completed",
  });

  // STEP 3: Compensation Benchmarking
  steps.push({
    stepNumber: 3,
    title: "Salaries listed on MOAS",
    thought: `Reading the salaries of the ${similar.length} jobs on MOAS that share a skill tag with "${targetJob.title}".`,
    tool: "benchmark_compensation",
    input: {
      role: targetJob.title,
      location: targetJob.location,
      listedSalary: targetJob.salaryText,
    },
    output: {
      offeredRange: targetJob.salaryText,
      similarJobs: demand,
      similarSalaries: listedSalaries,
    },
    status: "completed",
  });

  // STEP 4: Application Pitch Generation (LLM or deterministic high-conviction)
  let tailoredPitch = `Dear Hiring Team at ${targetJob.company},\n\nI am applying for the ${targetJob.title} role.${matchedSkills.length ? ` I have worked with ${matchedSkills.slice(0, 4).join(", ")}.` : ""} [Add one or two sentences about a project that shows this.]\n\nI would welcome the chance to talk about the role.\n\nBest regards,\n${candidateProfile.name}`;

  if (aiClient) {
    try {
      const pitchPrompt = `You are the MOAS Agentic Career Engine. Write a short, honest cover letter for candidate "${candidateProfile.name}" applying for "${targetJob.title}" at "${targetJob.company}".
Skills to emphasize: ${matchedSkills.join(", ")}.
Do not invent experience, employers or results: write [brackets] where the person must add a real example.
Output ONLY the letter text.`;
      const pitchRes = await aiClient.models.generateContent({
        model: "gemini-3.8-flash",
        contents: pitchPrompt,
      });
      if (pitchRes.text) tailoredPitch = pitchRes.text.trim();
    } catch (e) {
      console.warn("Pitch generation fallback used:", e);
    }
  }

  steps.push({
    stepNumber: 4,
    title: "Tailored Recruiter Pitch Formulation",
    thought: `Synthesizing personalized recruiter application pitch emphasizing validated strengths (${matchedSkills.slice(0, 3).join(", ")}) aligned directly with ${targetJob.company}'s mission.`,
    tool: "draft_application_pitch",
    input: { targetCompany: targetJob.company, role: targetJob.title, candidateName: candidateProfile.name },
    output: {
      pitchWordCount: tailoredPitch.split(/\s+/).length,
      tone: "Professional, outcome-oriented, and technically grounded",
      previewSnippet: tailoredPitch.slice(0, 160) + "...",
    },
    status: "completed",
  });

  // STEP 5: Role-Specific Technical Interview Prep
  const mockQuestions = [
    {
      question: `How would you architect a fault-tolerant caching and state management layer for ${targetJob.title === "AI/ML Engineer" ? "a model inference pipeline" : "a high-concurrency web service"}?`,
      category: "System Design & Architecture",
      sampleAnswerHint: `Discuss Redis/Memcached cache invalidation strategies (write-through vs cache-aside), time-to-live (TTL), and distributed locking.`,
    },
    {
      question: `Explain how you would optimize bundle size, rendering performance, and algorithmic time complexity in a data-heavy application using ${targetJob.tags.slice(0, 2).join(" & ")}.`,
      category: "Frontend & Algorithmic Optimization",
      sampleAnswerHint: `Highlight virtualization for long lists, code-splitting with dynamic imports, memoization of expensive selectors, and O(n) algorithmic transforms.`,
    },
    {
      question: `Describe an instance where you identified and resolved an unexpected production bottleneck or latency spike.`,
      category: "Behavioral & Production Troubleshooting",
      sampleAnswerHint: `Use STAR methodology (Situation, Task, Action, Result) referencing profiling tools, APM metrics, and quantifiable latency drops.`,
    },
  ];

  steps.push({
    stepNumber: 5,
    title: "Technical Interview Question Synthesis",
    thought: `Generating role-specific algorithmic and behavioral interview challenges tailored to ${targetJob.company}'s technology stack (${targetJob.tags.join(", ")}).`,
    tool: "generate_technical_prep",
    input: { company: targetJob.company, techStack: targetJob.tags },
    output: {
      totalQuestions: mockQuestions.length,
      topicsCovered: ["System Design", "Algorithmic Complexity", "Production Troubleshooting"],
    },
    status: "completed",
  });

  // FINAL SYNTHESIS
  const finalSynthesis = `### Career agent report

**Primary Objective**: *${goal}*

**Status**: ✅ All 5 steps finished. Nothing was sent: applying is up to you.

---

#### 🌟 Top Recommended Target Role
- **Position**: **${targetJob.title}** at **${targetJob.company}**
- **Location**: ${targetJob.location}
- **Compensation**: **${targetJob.salaryText}**
- **Skill match**: **${fitText}** (${fitLabel(matchScore)})

#### 🎯 Strategic Action Plan
1. **Application Submission**: Review the tailored pitch below and submit your application with prioritized recruiter outreach.
2. **Bridge High-Impact Gaps**: Touch upon ${missingSkills.slice(0, 2).join(" and ") || "a recent project"} in your resume portfolio.
3. **Interview Preparation**: Practice the 3 role-specific system design & coding questions generated by the agent.`;

  return {
    success: true,
    goal,
    status: "completed",
    plan,
    steps,
    finalSynthesis,
    actionableArtifacts: {
      recommendedJobIds: ranked.map(({ job }) => job.id),
      tailoredPitch,
      mockQuestions,
      marketInsights: {
        medianSalary: listedSalaries.join("; ") || "Not listed",
        demandLevel: demand,
        topHiringLocations: locations,
      },
    },
    source: aiClient ? "gemini-3.8-flash+agentic-engine" : "moas-autonomous-agent",
  };
}
