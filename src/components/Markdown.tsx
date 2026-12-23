import React from "react";

/** Shows the simple Markdown that the assistant writes. Everything stays text, so HTML in an answer is never run. */
function inline(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (/^`[^`]+`$/.test(part)) return <code key={i} className="px-1 rounded bg-slate-100">{part.slice(1, -1)}</code>;
    if (/^\*[^*]+\*$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

export const Markdown: React.FC<{ text: string }> = ({ text }) => (
  <div className="space-y-1.5 whitespace-normal break-words">
    {(text || "").split("\n").map((line, i) => {
      const heading = line.match(/^#{1,6}\s+(.*)/);
      if (heading) return <p key={i} className="font-bold pt-1.5">{inline(heading[1])}</p>;
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) return <hr key={i} className="border-slate-200" />;
      const item = line.match(/^(\s*)([-*•]|\d+\.)\s+(.*)/);
      if (item)
        return (
          <div key={i} className="flex gap-2" style={{ paddingLeft: Math.min(item[1].length, 6) * 4 }}>
            <span>{/\d/.test(item[2]) ? item[2] : "•"}</span>
            <span className="min-w-0">{inline(item[3])}</span>
          </div>
        );
      return line.trim() ? <p key={i}>{inline(line)}</p> : null;
    })}
  </div>
);
