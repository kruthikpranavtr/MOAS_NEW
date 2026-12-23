import test from "node:test";
import assert from "node:assert/strict";
import { jobSkills, matchSkills } from "../src/lib/skillMatch.js";
import { checkResume } from "../server/utils/resumeChecklist.js";
import { answerLive } from "../server/utils/liveAnswer.js";
import { handleRAGJobMatch, retrieveTopJobChunks } from "../server/ragEngine.js";
import { runCareerAgent } from "../server/agenticEngine.js";
import { aiService, DEFAULT_JOBS_CORPUS } from "../server/services/AIService.js";

test("skill match is the real share of required skills", () => {
  assert.equal(matchSkills([], ["React", "SQL"]).matchScore, 0);
  assert.equal(matchSkills(["ReactJS"], ["React", "SQL"]).matchScore, 50);
  assert.equal(matchSkills(["react", "sql"], ["React", "SQL"]).matchScore, 100);
  assert.equal(matchSkills(["React"], []).matchScore, null);
  assert.deepEqual(matchSkills(["Java"], ["JavaScript"]).matchedSkills, []); // Java is not JavaScript
  assert.deepEqual(jobSkills({ tags: [], requirements: ["Go"] }), ["Go"]);
});

test("resume checklist: scanned file gets no score, complete one passes", () => {
  assert.equal(checkResume("").score, null);
  const text = `Asha asha@example.com +91 90000 00000 github.com/asha Education B.Tech Projects Skills Python cut load time 30% ${"built and tested software ".repeat(50)}`;
  assert.equal(checkResume(text).score, 100);
  assert.ok(checkResume("word ".repeat(30)).score! < 30);
});

test("job match and agent never invent a score or a salary", async () => {
  const job = DEFAULT_JOBS_CORPUS[0];
  const nobody = { name: "A", role: "Cook", skills: ["Cooking"], experience: "" };
  const match = await handleRAGJobMatch(job, nobody, null);
  assert.equal(match.matchScore, 0);
  assert.equal(match.verifiedStrengths.length, 0);
  const run = await runCareerAgent("react developer", nobody, DEFAULT_JOBS_CORPUS, null);
  assert.ok(!JSON.stringify(run).includes("145,000"));
  const listed = DEFAULT_JOBS_CORPUS.map((j) => j.salaryText);
  for (const s of run.actionableArtifacts!.marketInsights!.medianSalary.split("; ")) assert.ok(listed.includes(s));
  assert.equal(retrieveTopJobChunks("zzzz", DEFAULT_JOBS_CORPUS).length, 0);
});

test("chat without a key says so", async () => {
  const res: any = await aiService.chat({ message: "Who is the chief minister of Tamil Nadu?" });
  assert.equal(res.live, false);
  assert.match(res.reply, /not connected/);
  assert.doesNotMatch(res.reply, /Hello!/); // "chief" contains "hi" but is not a greeting
});

test("live answer uses Google Search first and marks answers that did not", async () => {
  const calls: any[] = [];
  const fake = (searchWorks: boolean): any => ({
    models: {
      generateContent: async (req: any) => {
        calls.push(req);
        if (req.config.tools && !searchWorks) throw Object.assign(new Error("busy"), { status: 503 });
        return { text: "ok", candidates: [{ groundingMetadata: { groundingChunks: [{ web: { uri: "https://a.example", title: "A" } }, { web: { uri: "javascript:alert(1)" } }] } }] };
      },
    },
  });
  const live = await answerLive(fake(true), "q", "s");
  assert.deepEqual([live.live, live.sources.length], [true, 1]);
  assert.ok(calls[0].config.tools[0].googleSearch);
  assert.match(calls[0].config.systemInstruction, new RegExp(String(new Date().getFullYear())));
  assert.equal((await answerLive(fake(false), "q", "s")).live, false);
});
