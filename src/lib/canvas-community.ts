// Community Canvas links: the one thing This Cadence keeps in a shared store. Only a class code, a Canvas
// course link and a scrambled student marker (for counting each student once) are ever sent. No SBHS data.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

import { CANVAS_HOST } from "./canvas";
import { useLive, useStudent } from "./core-data";

export interface CommunityLink {
  classCode: string;
  courseId: string;
  url: string;
  /** Distinct students who confirmed this link for this class. */
  confirmations: number;
  /** Distinct students who reported it as wrong. */
  reports: number;
  mine: "confirm" | "report" | null;
}

export type CommunityAction = "confirm" | "report" | "withdraw";

/** How the shared store names a class: its class code, upper-cased with single spaces. */
export const communityCode = (code: string): string => code.trim().replace(/\s+/g, " ").toUpperCase();

/** A scrambled marker for one student. The store scrambles it again with its own secret and never returns it. */
export async function studentMarker(studentId: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`this-cadence:canvas-links:${studentId}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function fetchCommunityLinks(classCodes: string[], marker: string): Promise<CommunityLink[]> {
  const { data, error } = await supabase.rpc("canvas_links_for", { p_class_codes: classCodes.map(communityCode), p_marker: marker });
  if (error) throw new Error("Community Canvas links couldn't be loaded.");
  return data.flatMap((r): CommunityLink[] => /^\d{1,10}$/.test(r.course_id) ? [{
    classCode: r.class_code, courseId: r.course_id, url: `https://${CANVAS_HOST}/courses/${r.course_id}`,
    confirmations: r.confirmations, reports: r.reports, mine: r.mine === "confirm" || r.mine === "report" ? r.mine : null,
  }] : []);
}

export async function voteCommunityLink(classCode: string, courseId: string, marker: string, kind: CommunityAction): Promise<void> {
  const { error } = await supabase.rpc("canvas_link_vote", { p_class_code: communityCode(classCode), p_course_id: courseId, p_marker: marker, p_kind: kind });
  if (error) throw new Error(error.message.includes("too many") || error.message.includes("Too many") ? error.message : "The community link couldn't be updated. Try again in a moment.");
}

/** Removes every confirmation and report this student shared. */
export async function forgetCommunityVotes(marker: string): Promise<void> {
  const { error } = await supabase.rpc("canvas_votes_forget", { p_marker: marker });
  if (error) throw new Error("Your shared Canvas confirmations couldn't be removed. Try again in a moment.");
}

/**
 * The link offered as a class's community link: only links for that same class code, the most confirmed first,
 * and never one that is reported at least as often as it is confirmed.
 */
export function communityPick(links: CommunityLink[], classCode: string): CommunityLink | null {
  const code = communityCode(classCode);
  if (!code) return null;
  const usable = links.filter((l) => l.classCode === code && l.confirmations > 0 && l.confirmations > l.reports);
  return usable.toSorted((a, b) => b.confirmations - a.confirmations || a.reports - b.reports || a.courseId.localeCompare(b.courseId))[0] ?? null;
}

/** "Confirmed by you and 2 classmates", "Confirmed by 3 classmates" */
export function confirmationLabel(link: CommunityLink): string {
  const others = link.confirmations - (link.mine === "confirm" ? 1 : 0);
  const mates = `${others} ${others === 1 ? "classmate" : "classmates"}`;
  if (link.mine === "confirm") return others > 0 ? `Confirmed by you and ${mates}` : "Shared by you, not yet confirmed by a classmate";
  return `Confirmed by ${mates}`;
}

const KEY = ["community", "canvas-links"] as const;

/** Community links for the student's classes. Only for a signed-in student: the demo preview shares nothing. */
export function useCommunityLinks(classCodes: string[]) {
  const live = useLive();
  const { studentId } = useStudent();
  const client = useQueryClient();
  const codes = [...new Set(classCodes.map(communityCode).filter(Boolean))].toSorted();
  const markerQ = useQuery({
    queryKey: ["community", "marker", studentId ?? ""] as const,
    queryFn: () => studentMarker(studentId ?? ""),
    enabled: live && !!studentId,
    staleTime: Infinity,
  });
  const marker = markerQ.data ?? null;
  const linksQ = useQuery({
    queryKey: [...KEY, codes, marker ?? ""] as const,
    queryFn: () => fetchCommunityLinks(codes, marker ?? ""),
    enabled: !!marker && codes.length > 0,
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const vote = useMutation({
    mutationFn: (v: { classCode: string; courseId: string; kind: CommunityAction }) => {
      if (!marker) throw new Error("Log in with SBHS to share or confirm Canvas links.");
      return voteCommunityLink(v.classCode, v.courseId, marker, v.kind);
    },
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
  return { available: !!marker, marker, links: linksQ.data ?? [], loading: !!marker && codes.length > 0 && linksQ.isPending, error: linksQ.error, vote };
}
