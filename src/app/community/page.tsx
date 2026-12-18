"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Heart,
  MapPin,
  MessageSquare,
  Plus,
  Wrench,
  X,
} from "lucide-react";
import { formatRelativeTime } from "@/lib/utils";
import { PAKISTAN_CITIES } from "@/data/pakistan-cities";

interface PollOption {
  id: string;
  label: string;
  votes: number;
}

interface CommunityPost {
  id: string;
  authorName: string;
  category: "trip_report" | "question" | "poll";
  city: string;
  title: string;
  body: string;
  pollOptions: PollOption[] | null;
  likesCount: number;
  createdAt: string;
}

const EV_SERVICES_DIRECTORY = [
  {
    name: "BYD Mega Motor Pakistan",
    category: "Official EV Dealership & Service",
    cities: "Lahore, Karachi, Islamabad",
    notes: "Authorized sales & CCS2 service centers for BYD Atto 3, Seal, Dolphin.",
  },
  {
    name: "Hubco Green / PSO EV Infrastructure",
    category: "DC Fast Charging Network",
    cities: "M-2 Motorway, Lahore, Karachi, Islamabad",
    notes: "Commercial DC fast charging corridor partnerships across major PSO sites.",
  },
  {
    name: "MG Motors Pakistan",
    category: "EV Dealership & Maintenance",
    cities: "Lahore, Karachi, Islamabad",
    notes: "Support for MG ZS EV, MG4 EV, and Type 2 / CCS2 diagnostics.",
  },
  {
    name: "Changan / Deepal Pakistan",
    category: "NEV Service & Wallbox Support",
    cities: "Karachi, Lahore, Islamabad",
    notes: "Authorized support for Deepal S07 & L07 pure EV and REEV models.",
  },
  {
    name: "DFML / Honri Pakistan",
    category: "City EV Sales & AC Service",
    cities: "Lahore, Rawalpindi, Karachi",
    notes: "Urban micro-EV support for Honri Ve 2.0 & Ve 3.0 (AC charging systems).",
  },
];

export default function CommunityPage() {
  const [tab, setTab] = useState<"feed" | "services">("feed");
  const [category, setCategory] = useState<"all" | "trip_report" | "question" | "poll">("all");
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [composeOpen, setComposeOpen] = useState(false);

  const [newPost, setNewPost] = useState({
    category: "trip_report" as "trip_report" | "question" | "poll",
    city: "Lahore",
    title: "",
    body: "",
    pollOption1: "",
    pollOption2: "",
    pollOption3: "",
  });

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/community?category=${category}`);
      const json = (await res.json()) as { posts?: CommunityPost[] };
      setPosts(json.posts ?? []);
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const handleLike = async (postId: string) => {
    await fetch("/api/community", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "like", postId }),
    });
    await loadPosts();
  };

  const handleVote = async (postId: string, optionId: string) => {
    await fetch("/api/community", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "vote", postId, optionId }),
    });
    await loadPosts();
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    const pollOptions =
      newPost.category === "poll"
        ? [newPost.pollOption1, newPost.pollOption2, newPost.pollOption3]
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    const res = await fetch("/api/community", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: newPost.category,
        city: newPost.city,
        title: newPost.title,
        body: newPost.body,
        pollOptions,
      }),
    });
    if (res.ok) {
      setComposeOpen(false);
      setNewPost({
        category: "trip_report",
        city: "Lahore",
        title: "",
        body: "",
        pollOption1: "",
        pollOption2: "",
        pollOption3: "",
      });
      await loadPosts();
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
            <MessageSquare className="h-6 w-6 text-[#d4ff3a]" /> Pakistan EV Community &amp; Services
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Share motorway trip reports, ask charging questions, vote in EV polls, and browse
            authorized EV service centers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="rounded-full border border-white/10 bg-[#14161a] p-1 flex text-xs">
            <button
              type="button"
              onClick={() => setTab("feed")}
              className={`rounded-full px-3.5 py-1.5 font-bold ${
                tab === "feed" ? "bg-[#d4ff3a] text-[#0b0c0e]" : "text-zinc-300"
              }`}
            >
              Community Feed
            </button>
            <button
              type="button"
              onClick={() => setTab("services")}
              className={`rounded-full px-3.5 py-1.5 font-bold ${
                tab === "services" ? "bg-[#d4ff3a] text-[#0b0c0e]" : "text-zinc-300"
              }`}
            >
              EV Services
            </button>
          </div>

          {tab === "feed" && (
            <button
              type="button"
              onClick={() => setComposeOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#d4ff3a] px-4 py-2 text-xs font-extrabold text-[#0b0c0e] hover:bg-[#e2ff6e]"
            >
              <Plus className="h-3.5 w-3.5" /> New Post
            </button>
          )}
        </div>
      </div>

      {tab === "feed" ? (
        <>
          <div className="flex flex-wrap gap-2 text-xs">
            {(
              [
                { id: "all", label: "All Posts" },
                { id: "trip_report", label: "Trip Reports" },
                { id: "question", label: "Q&A" },
                { id: "poll", label: "Polls" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCategory(f.id)}
                className={`rounded-full px-3.5 py-1.5 font-semibold border ${
                  category === f.id
                    ? "border-[#d4ff3a] bg-[#d4ff3a]/15 text-[#d4ff3a]"
                    : "border-white/10 bg-[#14161a] text-zinc-300"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {composeOpen && (
            <form
              onSubmit={handleCreatePost}
              className="glass-panel rounded-3xl p-5 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">Create Community Post</span>
                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  className="text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <select
                  value={newPost.category}
                  onChange={(e) =>
                    setNewPost({
                      ...newPost,
                      category: e.target.value as typeof newPost.category,
                    })
                  }
                  className="rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
                >
                  <option value="trip_report">Trip Report</option>
                  <option value="question">Question</option>
                  <option value="poll">Poll</option>
                </select>
                <select
                  value={newPost.city}
                  onChange={(e) => setNewPost({ ...newPost, city: e.target.value })}
                  className="rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
                >
                  <option value="Pakistan">All Pakistan</option>
                  {PAKISTAN_CITIES.filter((c) => c.name !== "All Pakistan").map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                required
                minLength={5}
                placeholder="Headline (e.g., Lahore to Islamabad in BYD Atto 3)"
                value={newPost.title}
                onChange={(e) => setNewPost({ ...newPost, title: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
              />
              <textarea
                required
                minLength={5}
                rows={3}
                placeholder="Share details, charging stops, or your question..."
                value={newPost.body}
                onChange={(e) => setNewPost({ ...newPost, body: e.target.value })}
                className="w-full rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
              />

              {newPost.category === "poll" && (
                <div className="grid sm:grid-cols-3 gap-2">
                  <input
                    required
                    placeholder="Poll Option 1"
                    value={newPost.pollOption1}
                    onChange={(e) => setNewPost({ ...newPost, pollOption1: e.target.value })}
                    className="rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
                  />
                  <input
                    required
                    placeholder="Poll Option 2"
                    value={newPost.pollOption2}
                    onChange={(e) => setNewPost({ ...newPost, pollOption2: e.target.value })}
                    className="rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
                  />
                  <input
                    placeholder="Poll Option 3 (Optional)"
                    value={newPost.pollOption3}
                    onChange={(e) => setNewPost({ ...newPost, pollOption3: e.target.value })}
                    className="rounded-2xl border border-white/15 bg-[#0b0c0e] px-3 py-2 text-white"
                  />
                </div>
              )}

              <button
                type="submit"
                className="rounded-full bg-[#d4ff3a] px-5 py-2 font-extrabold text-[#0b0c0e]"
              >
                Publish Post
              </button>
            </form>
          )}

          {loading ? (
            <div className="text-xs text-zinc-400">Loading community feed...</div>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => {
                const totalVotes =
                  post.pollOptions?.reduce((sum, o) => sum + o.votes, 0) ?? 0;
                return (
                  <div key={post.id} className="glass-panel rounded-3xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#d4ff3a]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#d4ff3a]">
                          {post.category.replace("_", " ")}
                        </span>
                        <span className="font-semibold text-white">{post.authorName}</span>
                        <span className="text-zinc-500">• {post.city}</span>
                      </div>
                      <span className="text-zinc-500">{formatRelativeTime(post.createdAt)}</span>
                    </div>

                    <h2 className="text-base font-bold text-white">{post.title}</h2>
                    <p className="text-xs text-zinc-300 leading-relaxed">{post.body}</p>

                    {post.pollOptions && (
                      <div className="space-y-2 pt-1">
                        {post.pollOptions.map((opt) => {
                          const pct =
                            totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleVote(post.id, opt.id)}
                              className="w-full text-left relative overflow-hidden rounded-2xl border border-white/10 bg-[#181a1f] px-3.5 py-2.5 text-xs hover:border-[#d4ff3a]/50"
                            >
                              <div
                                className="absolute inset-y-0 left-0 bg-[#d4ff3a]/15 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                              <div className="relative flex items-center justify-between">
                                <span className="font-semibold text-white">{opt.label}</span>
                                <span className="text-[#d4ff3a] font-bold">
                                  {pct}% ({opt.votes})
                                </span>
                              </div>
                            </button>
                          );
                        })}
                        <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                          <BarChart3 className="h-3 w-3" /> {totalVotes} total votes • Tap an
                          option to vote
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-white/5 flex items-center gap-4 text-xs">
                      <button
                        type="button"
                        onClick={() => handleLike(post.id)}
                        className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-[#d4ff3a]"
                      >
                        <Heart className="h-3.5 w-3.5" /> {post.likesCount} Likes
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {EV_SERVICES_DIRECTORY.map((srv) => (
            <div key={srv.name} className="glass-panel rounded-3xl p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d4ff3a]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#d4ff3a]">
                  <Wrench className="h-3 w-3" /> {srv.category}
                </span>
              </div>
              <h3 className="text-base font-bold text-white">{srv.name}</h3>
              <p className="text-xs text-zinc-400 flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#d4ff3a]" /> {srv.cities}
              </p>
              <p className="text-xs text-zinc-300 leading-relaxed">{srv.notes}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
