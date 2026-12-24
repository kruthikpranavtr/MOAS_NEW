import { unzipSync } from "fflate";

/**
 * Standard list of tech, ML, and algorithmic skills recognized by MOAS.
 */
export const KNOWN_TECHNICAL_SKILLS = [
  "Python",
  "PyTorch",
  "TensorFlow",
  "Scikit-Learn",
  "Keras",
  "Machine Learning",
  "Deep Learning",
  "Computer Vision",
  "NLP",
  "Natural Language Processing",
  "LLMs",
  "Transformers",
  "LangChain",
  "vLLM",
  "Data Science",
  "Pandas",
  "NumPy",
  "OpenCV",
  "TypeScript",
  "JavaScript",
  "React",
  "Next.js",
  "Node.js",
  "Express",
  "HTML5",
  "CSS3",
  "TailwindCSS",
  "Redux",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "SQLite",
  "SQL",
  "Docker",
  "Kubernetes",
  "AWS",
  "GCP",
  "Azure",
  "Linux",
  "Git",
  "CI/CD",
  "GitHub Actions",
  "REST APIs",
  "GraphQL",
  "Microservices",
  "System Design",
  "Distributed Systems",
  "Algorithms",
  "Data Structures",
  "Java",
  "C++",
  "C#",
  "Go",
  "Rust",
  "Swift",
  "Kotlin",
];

/**
 * Text of a PDF, also when its fonts are embedded (as Word and Google Docs do). Empty for a scanned page.
 */
export async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  try {
    const { extractText } = await import("unpdf");
    const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
    return text.replace(/[ \t]+/g, " ").trim();
  } catch {
    return "";
  }
}

const MAX_DOCUMENT_XML = 20 * 1024 * 1024;

/**
 * Text of a Word file, one line for each paragraph.
 */
export function extractTextFromDocx(buffer: Buffer): string {
  try {
    const name = "word/document.xml";
    const files = unzipSync(new Uint8Array(buffer), { filter: (f) => f.name === name && f.originalSize <= MAX_DOCUMENT_XML });
    if (!files[name]) return "";
    return new TextDecoder()
      .decode(files[name])
      .replace(/<w:(?:tab|br)\b[^>]*>/g, " ")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
      .replace(/[ \t]+/g, " ")
      .replace(/\s*\n\s*/g, "\n")
      .trim();
  } catch {
    return "";
  }
}

/**
 * Extracts technical skills from text using regex boundary matching.
 */
export function extractSkillsFromText(text: string): string[] {
  if (!text) return [];

  const foundSkills = new Set<string>();
  const normalizedText = ` ${text} `.toLowerCase();

  for (const skill of KNOWN_TECHNICAL_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Match with boundary or non-word symbols to support C++, C#, etc.
    const regex = new RegExp(`(?:^|[^a-zA-Z0-9#+])${escaped}(?:$|[^a-zA-Z0-9#+])`, "i");
    if (regex.test(normalizedText)) {
      foundSkills.add(skill);
    }
  }

  return Array.from(foundSkills);
}
