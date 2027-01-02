"use client";

import React, { useEffect, useState } from "react";
import Post from "./Post";
import type { Post as PostType } from "@/types";
import Search from "./Search";
import CreatePost from "./CreatePost";

const Posts = () => {
  const [posts, setPosts] = useState<any>([]);
  const cursor = React.useRef<string|null>(null);
  const pending = React.useRef(false);
  const done = React.useRef(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);
  const [hasMore,setHasMore]=useState(true);
  const fetchPosts=React.useCallback(async()=>{
    if(pending.current || done.current) return;
    pending.current=true;
    setLoading(true);
    setError(false);
    try{
      const query=cursor.current ? "?cursor="+encodeURIComponent(cursor.current) : "";
      const res=await fetch(process.env.NEXT_PUBLIC_API_URL+"/posts"+query,{credentials:"include",cache:"no-store"});
      if(!res.ok) throw new Error("Feed unavailable");
      const data=await res.json();
      cursor.current=data.nextCursor;
      done.current=!data.nextCursor;
      setHasMore(!done.current);
      setPosts((prev:PostType[])=>{
        const seen=new Set(prev.map(p=>p._id));
        return [...prev,...data.posts.filter((p:PostType)=>!seen.has(p._id))];
      });
    }catch{setError(true)}
    finally{pending.current=false;setLoading(false)}
  },[]);
  useEffect(()=>{
    void fetchPosts();
    const scroll=()=>{
      if(window.innerHeight+window.scrollY>=document.body.offsetHeight-200) void fetchPosts();
    };
    window.addEventListener("scroll",scroll);
    return ()=>window.removeEventListener("scroll",scroll);
  },[fetchPosts]);

  return (
    <div className="flex flex-col gap-6 max-w-2xl mx-auto">
      {posts.length === 0 && !loading && (
        <div className="card empty-state py-16">
          <p className="text-lg font-medium mb-1">No posts yet</p>
          <p className="text-sm text-muted">
            Follow people or create your first post to get started
          </p>
        </div>
      )}
        <CreatePost />

      {posts.map((post:any) => (
        <Post key={post._id} post={post} setPosts={setPosts} />
      ))}

      {loading && (
        <div className="flex items-center justify-center gap-3 py-8 text-muted">
          <span className="spinner" aria-hidden />
          <span className="text-sm">Loading posts...</span>
        </div>
      )}

      <div className="flex justify-center pb-8">
        <button
          hidden={!hasMore} disabled={loading} onClick={fetchPosts}
          className="btn btn-secondary btn-md"
          type="button"
        >
          {error ? "Retry loading posts" : "Load more"}
        </button>
      </div>
    </div>
  );
};

export default Posts;
