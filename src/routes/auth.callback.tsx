import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { ImportProgress, LoginButton } from "@/components/session-gate";
import { ErrorState } from "@/components/ui-bits";
import { pageHead } from "@/lib/head";
import { completeLogin } from "@/lib/sbhs/auth";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({ meta: [...pageHead("Connecting", "Finishing your SBHS sign-in.").meta, { name: "robots", content: "noindex" }] }),
  component: Callback,
});

function Callback() {
  const navigate = useNavigate();
  const [error, setError] = useState<Error | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    if (!code || !state) {
      const reason = params.get("error");
      setError(new Error(reason === "access_denied" ? "You chose not to share your SBHS data." : "SBHS didn't send back a sign-in code."));
      return;
    }
    completeLogin(code, state).then(
      () => {
        void navigate({ to: "/", replace: true });
      },
      (e: unknown) => setError(e instanceof Error ? e : new Error("Sign-in failed.")),
    );
  }, [navigate]);

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-md space-y-4 text-center">
          <ErrorState error={error} />
          <LoginButton label="Try again with SBHS" />
        </div>
      </main>
    );
  }
  return <ImportProgress step={0} />;
}
