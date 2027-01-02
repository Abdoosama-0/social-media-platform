"use client";

import Link from "next/link";
import React from "react";
import { HiOutlineSearch } from "react-icons/hi";
import type { SearchUser } from "@/types";

const Search = ({onSelect}: {onSelect?: () => void}) => {
  const root = React.useRef<HTMLDivElement>(null);
  const inputId = React.useId();
  const pending = React.useRef<AbortController | null>(null);
  const [loading,setLoading] = React.useState(false);
  React.useEffect(() => {
    const outside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setFocused(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      pending.current?.abort();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<SearchUser[]>([]);
  const [focused, setFocused] = React.useState(false);

  const handleSearch = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setFocused(true);
    setQuery(value);
    setResults([]);
    setLoading(!!value.trim());

    if (!value.trim()) {
      return;
    }

    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/search?q=${encodeURIComponent(value.trim())}`,
        {
          credentials: "include", signal: controller.signal,
        }
      );

      const data = await res.json();
      if (!controller.signal.aborted && res.ok && Array.isArray(data.results)) setResults(data.results);
    } catch (error) {
      if (!controller.signal.aborted) console.error(error);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const showResults = focused && query.trim() && results.length > 0;

  return (
    <div ref={root} className="relative max-w-xl" onKeyDown={e => {if (e.key === "Escape") setFocused(false)}}>
      <label htmlFor={inputId} className="sr-only">
        Search users
      </label>
      <div className="relative">
        <HiOutlineSearch
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
          aria-hidden
        />
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={handleSearch}
          onFocus={() => setFocused(true)}
          onClick={() => setFocused(true)}
          placeholder="Search users..."
          className="input pl-10"
          autoComplete="off"
        />
      </div>

      {showResults && (
        <div
          className="absolute top-full left-0 right-0 mt-2 card overflow-hidden z-20"
          role="group"
          aria-label="Search results"
        >
          {results.map((user) => (
            <Link
              href={`/${user._id}`}
              key={user._id}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-hover border-b border-border last:border-b-0"
              onNavigate={() => {
                setFocused(false);
                setQuery("");
                onSelect?.();
              }}
            >
              <img
                src={user.profileImageURL || "/default-profile.png"}
                alt=""
                className="avatar avatar-md"
              />
              <div className="min-w-0 flex-1">
                <p className="font-medium truncate">{user.name}</p>
                <p className="text-sm text-muted truncate">@{user.username}</p>
              </div>
            </Link>
          ))}
        </div>
      )}

      {focused && query.trim() && !loading && results.length === 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 card px-4 py-6 empty-state z-20">
          <p className="text-sm">No users found</p>
        </div>
      )}
    </div>
  );
};

export default Search;
