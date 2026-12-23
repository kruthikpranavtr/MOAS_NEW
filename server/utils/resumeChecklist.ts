/** Simple checks anyone can verify by reading the resume. No guessing. */
export interface ResumeCheck {
  label: string;
  passed: boolean;
  tip: string;
}

export function checkResume(text: string): { score: number | null; checks: ResumeCheck[] } {
  const words = (text || "").split(/\s+/).filter(Boolean).length;
  if (words < 20) return { score: null, checks: [] }; // no readable text, for example a scanned image

  const has = (re: RegExp) => re.test(text);
  const checks: ResumeCheck[] = [
    { label: "Email address", passed: has(/[\w.+-]+@[\w-]+\.[\w.]+/), tip: "Add your email address at the top." },
    { label: "Phone number", passed: has(/(?:\+?\d[\s().-]?){10,}/), tip: "Add a phone number." },
    { label: "Education section", passed: has(/\b(education|academic|degree|university|college|b\.?\s?tech|b\.?e\b)/i), tip: "Add an Education section with your degree and year." },
    { label: "Experience or projects", passed: has(/\b(experience|internship|projects?|employment)\b/i), tip: "Add your work experience, internships or projects." },
    { label: "Skills section", passed: has(/\bskills?\b/i), tip: "Add a Skills section that lists your tools and languages." },
    { label: "Results with numbers", passed: has(/\b\d+(\.\d+)?\s?(%|percent|x\b|users|students|ms\b|hours|lakh|crore|k\b)/i), tip: "Give results with numbers, such as how many users or how much faster." },
    { label: "Link to your work", passed: has(/(github|linkedin|gitlab|kaggle)\.com|https?:\/\//i), tip: "Add a link to GitHub, LinkedIn or a portfolio." },
    { label: "Reasonable length", passed: words >= 150 && words <= 1200, tip: words < 150 ? "The resume is very short. Describe your work in more detail." : "The resume is long. Keep it to one or two pages." },
  ];
  return { score: Math.round((checks.filter((c) => c.passed).length / checks.length) * 100), checks };
}
