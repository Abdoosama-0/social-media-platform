"use client";

import { useUserData } from "../store/userData";
import Main from "@/components/Main";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const setUser = useUserData((state) => state.setUser);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const router = useRouter();

  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    let active = true;

    const checkLoginStatus = async () => {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL;
        if (!apiUrl) {
          setError("Server address is missing (NEXT_PUBLIC_API_URL).");
          return;
        }
        const res = await fetch(apiUrl + "/users/me", {
          credentials: "include",
          signal: controller.signal,
        });
        if (!active) return;
        if (res.status === 401) {
          router.replace("/login");
          return;
        }

        const data = await res.json().catch((err) => {
          if (err instanceof SyntaxError) return null;
          throw err;
        });
        if (!active) return;
        if (!res.ok) {
          const message = data?.msg || data?.message || data?.error;
          setError("HTTP " + res.status + " - " +
            (typeof message === "string" ? message : "Unable to load your account."));
          return;
        }
        if (!data?.user?.username || !data.user._id) {
          setError("The server returned an invalid account response.");
          return;
        }

        const user = data.user;
        setUser({
          userName: user.username,
          email: user.email,
          id: user._id,
          photo: user.profileImageURL,
          role: user.role,
        });
        setIsAuthenticated(true);
        if (window.location.hash === "#google-login") {
          window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
          alert("Welcome back, " + user.username + "!");
        }
      } catch {
        if (active) {
          setError(controller.signal.aborted
            ? "The server did not respond within 15 seconds."
            : "Could not connect to the server. Check your connection and try again.");
        }
      } finally {
        window.clearTimeout(timeout);
        if (active) setChecking(false);
      }
    };

    checkLoginStatus();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt, router, setUser]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 min-h-[calc(100vh-3.5rem)] px-4 text-center">
        <p role="alert" className="text-red-500">{error}</p>
        <button
          className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-white"
          onClick={() => {
            setError("");
            setChecking(true);
            setAttempt((value) => value + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  if (checking) {
    return (
      <div className="flex items-center justify-center min-h-[calc(100vh-3.5rem)]">
        <div className="flex items-center gap-3 text-muted">
          <span className="spinner" aria-hidden />
          <span>Loading...</span>
        </div>
      </div>
    );
  }

  return <div>{isAuthenticated && <Main />}</div>;
}
