import React, { useEffect, useRef, useState } from "react";
import { hasKey, server, setKey, startAgain } from "./client";

const REPO = "https://github.com/kruthikpranavtr/MOAS_NEW";

/** Says what this page is: the full app with sample jobs, running inside the visitor's browser. */
export const ServerNotice: React.FC = () => {
  const [state, setState] = useState(server.state);
  const [key, setKeyState] = useState(hasKey());
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { server.onChange = () => setState(server.state); setState(server.state); }, []);
  const link = "underline font-semibold py-2 cursor-pointer";

  return (
    <>
      <div role="status" className="bg-indigo-950 text-white text-sm px-4 py-1.5 flex flex-wrap items-center justify-center gap-x-4 text-center">
        {state === "starting" && <span className="py-2">Starting the MOAS server in your browser. The first time it downloads about 6 MB.</span>}
        {state === "failed" && <span className="py-2">MOAS could not start in this browser. Update it or leave private mode, then reload, or <a className={link} href={`${REPO}#readme`}>run it yourself</a>.</span>}
        {state === "ready" && (
          <>
            <span className="py-2">Demo with sample jobs, not real openings. Everything stays in this browser.</span>
            <button type="button" className={link} onClick={() => box.current?.showModal()}>{key ? "Change Gemini key" : "Turn on AI"}</button>
            <button type="button" className={link} onClick={() => { if (confirm("Delete this demo's accounts, jobs and files, and start again?")) void startAgain(); }}>Start again</button>
          </>
        )}
      </div>
      <dialog ref={box} aria-labelledby="key-title" className="m-auto rounded-2xl p-6 w-[min(26rem,calc(100vw-2rem))] text-slate-900 backdrop:bg-slate-900/60">
        <form method="dialog" className="grid gap-3" onSubmit={(e) => { const v = String(new FormData(e.currentTarget).get("key") || "").trim(); if (v) { setKey(v); setKeyState(true); } e.currentTarget.reset(); }}>
          <h2 id="key-title" className="text-lg font-bold">Your Gemini API key</h2>
          <p className="text-sm">The assistant, resume analysis and job writer use your own key. <a className="underline font-semibold text-indigo-700" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Get one from Google AI Studio</a>. It stays in this browser and is sent only to Google.</p>
          <label className="grid gap-1 text-sm font-semibold">Key<input name="key" type="password" autoComplete="off" className="border border-slate-400 rounded-lg px-3 py-2.5 font-normal" /></label>
          <div className="flex flex-wrap gap-2">
            <button className="bg-indigo-700 text-white font-semibold rounded-lg px-4 py-2.5">Save key</button>
            {key && <button type="button" className="border border-slate-300 rounded-lg px-4 py-2.5 font-semibold" onClick={() => { setKey(""); setKeyState(false); box.current?.close(); }}>Remove key</button>}
            <button type="button" className="border border-slate-300 rounded-lg px-4 py-2.5 font-semibold" onClick={() => box.current?.close()}>Cancel</button>
          </div>
        </form>
      </dialog>
    </>
  );
};
