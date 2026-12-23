import React, { useEffect, useState } from "react";

const REPO = "https://github.com/kruthikpranavtr/MOAS_NEW";

/** Tells visitors of a page without a server (GitHub Pages) why they cannot log in. */
export const ServerNotice: React.FC = () => {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => setOffline(!(res.headers.get("content-type") || "").includes("json")))
      .catch(() => setOffline(true));
  }, []);

  if (!offline) return null;
  return (
    <p role="status" className="bg-indigo-900 text-white text-sm text-center px-4 py-3">
      The MOAS server is not connected to this page, so login and sign-up do not work here.{" "}
      <a className="underline font-semibold" href={`${REPO}/blob/main/MOAS_Platform_Demo_Walkthrough.mp4`}>Watch the demo video</a>{" "}
      or <a className="underline font-semibold" href={`${REPO}#readme`}>run the app yourself</a>.
    </p>
  );
};
