"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Profile from "@/components/profile";
import type { Post, ProfileData } from "@/types";

const Page = () => {
  const params = useParams();
  const userId = params.user as string;

  const [posts, setPosts] = useState<Post[]>([]);
  const [data, setData] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const getUserPosts = async () => {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/users/${encodeURIComponent(userId)}`, {
          signal: controller.signal,
          credentials: "include",
        });

        const responseData = await res.json();

        if (controller.signal.aborted) return;
        if (!res.ok || !responseData.user) {
          setError(res.status === 404 ? "User not found." : res.status === 401 ? "Please sign in again." : "Could not load this profile.");
          return;
        }
        setData(responseData);
        setPosts(responseData.user.posts ?? []);
      } catch {
        if (!controller.signal.aborted) setError("Could not load this profile.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    if (userId) {
      getUserPosts();
    }
    return () => controller.abort();
  }, [userId]);

  if (error) return <p role="alert" className="page-container py-20 text-center">{error}</p>;
  if (loading) {
    return (
      <div className="page-container flex items-center justify-center py-20">
        <div className="flex items-center gap-3 text-muted">
          <span className="spinner" aria-hidden />
          <span>Loading profile...</span>
        </div>
      </div>
    );
  }

  return <Profile setData={setData} data={data} posts={posts} setPosts={setPosts} />;
};

export default Page;
