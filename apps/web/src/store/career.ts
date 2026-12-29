"use client";
import { keepsInBell } from "./bellChoices";
import { create } from "zustand";
import { addNotification, mergeNotifications, mergeReminded } from "@/domain/career/notifications";
import { persist } from "zustand/middleware";
import { createRemoteStorage } from "./remoteStorage";
import type { ActivityItem, CareerDNA, CareerInsight, Notification, UpcomingItem } from "@/domain/career/types";
import { EMPTY_DNA } from "@/domain/career/types";
import { computeLearnedSignals, type InteractionRecord, type LearnedSignal, type RejectionRecord, type SearchRecord } from "@/domain/career/learning";
import { newId } from "@/lib/ids";
import { remembered } from "@/wonderworks/catalog";
import { MAX_SAVED_RESUMES, type SavedResume } from "@/domain/resume/saved";
import type { BaseResumeRef } from "@/domain/resume/files";
import { MAX_ROLES, withoutResume, type CareerRole, type RoleInput } from "@/domain/career/roles";
import type { CoursePrefs } from "@/domain/skills/courseCatalogue";
import { MAX_PATH, togglePath, type LastLessons } from "@/domain/skills/learningPath";
import type { MemoryKey, RememberedAnswer } from "@/domain/jobs-apply/types";

export interface SavedSkill {
  name: string;
  kind: "skill" | "certification";
  level: 0 | 1 | 2 | 3 | 4;
  savedAt: string;
  updatedAt: string;
}

const sameSkill = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

interface CareerState {
  dna: CareerDNA;
  onboarded: boolean;
  activity: ActivityItem[];
  upcoming: UpcomingItem[];
  insights: CareerInsight[];
  notifications: Notification[];
  plan: "free" | "pro";
  /** Follow-up ids already turned into a notification, so reminders fire once. */
  reminded: string[];
  markReminded: (id: string) => void;
  /** The server's copy of the bell and raised reminders, folded in (a change only when it adds something). */
  mergeInbox: (inbox: { notifications?: Notification[]; reminded?: string[] }) => void;
  /** Every "not for me" rejection, capped, with the reason if the candidate gave one. Feeds computeLearnedSignals. */
  rejectionHistory: RejectionRecord[];
  /** Signal ids the candidate dismissed — never resurfaced even once evidence clears the threshold again. */
  dismissedSignals: string[];
  /** Recomputed after every rejection change; read by matching (spec: "not for me" must affect ranking). */
  learnedSignals: LearnedSignal[];
  /** Jobs the candidate saved or applied to, capped. The positive half of the learning loop. */
  interactionHistory: InteractionRecord[];
  /** Places the candidate typed into searches, capped. */
  searchHistory: SearchRecord[];
  recordInteraction: (record: InteractionRecord) => void;
  /** Unsaving takes back that one piece of evidence; an application, once made, stays. */
  clearInteraction: (jobId: string, kind: InteractionRecord["kind"]) => void;
  recordSearch: (locations: string[]) => void;
  /** Records one rejection and recomputes learned signals from the full history. */
  recordRejection: (record: RejectionRecord) => void;
  /** Undoing a rejection removes that one record and recomputes — the signal can lose its evidence. */
  clearRejection: (jobId: string) => void;
  /** The candidate agrees the pattern is real; status becomes visible history, behavior is unchanged (it was already active). */
  confirmLearnedSignal: (id: string) => void;
  /** Turns a signal off and remembers not to suggest it again. */
  dismissLearnedSignal: (id: string) => void;
  updateDNA: (patch: Partial<CareerDNA>) => void;
  /** The résumé template the candidate chose (presentation only — never changes a fact). */
  resumeTemplateId?: string;
  setResumeTemplate: (id: string) => void;
  /** Generated résumés, newest first; each a snapshot with its template version. */
  savedResumes: SavedResume[];
  /** The candidate's default résumé: one of their uploaded files or a generated one. Never chosen for them. */
  baseResume?: BaseResumeRef;
  setBaseResume: (ref: BaseResumeRef | undefined) => void;
  /** Roles the candidate is open to, each a way to search with its own terms, goal and base résumé. */
  roles: CareerRole[];
  addRole: (input: RoleInput) => CareerRole | null;
  updateRole: (id: string, input: RoleInput) => void;
  removeRole: (id: string) => void;
  /** An uploaded file was deleted: clear it wherever it was chosen (base résumé, roles). */
  forgetResumeFile: (id: string) => void;
  /** Answers the candidate gave on application forms, with when they last confirmed them (JobsApply §83–§85). Offered, never filled on their own. */
  answerMemory: RememberedAnswer[];
  /** `question` names a "custom" answer — one learned from an employer's own question. */
  rememberAnswer: (key: MemoryKey, value: string, question?: string, confirmedAt?: string) => void;
  forgetAnswer: (key: MemoryKey, question?: string) => void;
  saveResume: (r: Omit<SavedResume, "id" | "createdAt">) => SavedResume;
  deleteResume: (id: string) => void;
  /** The candidate's name for a generated résumé (the file name employers see); blank goes back to the template's name. */
  renameResume: (id: string, name: string) => void;
  /** The candidate's own edits to a generated résumé (from its preview), with its new page count. */
  updateResume: (id: string, document: SavedResume["document"], pageCount: number) => void;
  completeOnboarding: () => void;
  addActivity: (item: Omit<ActivityItem, "id" | "at">) => void;
  addUpcoming: (item: Omit<UpcomingItem, "id">) => void;
  notify: (n: Omit<Notification, "id" | "at" | "read">) => void;
  markRead: (id?: string) => void;
  /** Done elsewhere (an application marked submitted): its notifications linking there are read. */
  markReadLinkingTo: (href: string) => void;
  setInsights: (insights: CareerInsight[]) => void;
  /** Skill Up suggestions (skills or certifications, lower-cased) the candidate doesn't want to learn; never suggested again until restored. */
  skillUpHidden: string[];
  hideSkillUp: (name: string) => void;
  restoreSkillUp: (name?: string) => void;
  /** Skills and certifications the candidate saved to learn, with how far they say they've got (My Saved Skills). */
  skillUpSaved: SavedSkill[];
  saveSkillUp: (name: string, kind: SavedSkill["kind"]) => void;
  unsaveSkillUp: (name: string) => void;
  /** Lessons of WonderWorks' own courses watched to the end, as "<course>/<lesson>". */
  courseLessonsWatched: string[];
  /** What the member said they want from Skill Up's courses: their work experience and interests. Unset: read from their Career Profile. */
  coursePrefs?: CoursePrefs;
  setCoursePrefs: (prefs: CoursePrefs) => void;
  /** The last searches of Skill Up's courses, newest first; apart from Find's, which are each kind's own. */
  recentCourseSearches: string[];
  rememberCourseSearch: (text: string) => void;
  forgetCourseSearch: (text: string) => void;
  markLessonWatched: (key: string) => void;
  /** The member's learning path: the courses they chose, in their order. */
  learningPath: string[];
  setLearningPath: (slugs: string[]) => void;
  toggleLearningPath: (slug: string) => void;
  /** The lesson last opened in each course, so it's there to continue before one is finished. */
  courseLastLessons: LastLessons;
  openedLesson: (course: string, lesson: string) => void;
  /** The second the course's last video was left at; 0 once it's watched to its end. */
  leftLesson: (course: string, lesson: string, seconds: number) => void;
  /** Courses on the path set aside for now: not played by the path, until resumed or opened. */
  coursesPaused: string[];
  pauseCourse: (slug: string, on: boolean) => void;
  /** Replaces one course's finished lessons and where it was left: mark as done, start over, and their undo. */
  setCourseLessons: (slug: string, watched: string[], last?: LastLessons[string]) => void;
  /** The candidate's own rating of their progress, 0 (not started) to 4. */
  setSkillUpLevel: (name: string, level: SavedSkill["level"]) => void;
}

/** How many searches Skill Up keeps (owner, 2026-12-29: "Show the last 5"). */
export const RECENT_COURSE_SEARCHES = 5;

/** Every learned signal, recomputed from the full history; confirmed ones stay confirmed, dismissed ones stay gone. */
function relearn(s: Pick<CareerState, "rejectionHistory" | "interactionHistory" | "searchHistory" | "dismissedSignals" | "learnedSignals" | "dna">) {
  const confirmed = new Set(s.learnedSignals.filter((x) => x.status === "confirmed").map((x) => x.id));
  const learnedSignals = computeLearnedSignals(s.rejectionHistory, new Set(s.dismissedSignals), { interactions: s.interactionHistory ?? [], searches: s.searchHistory ?? [], dna: s.dna, confirmed });
  return { rejectionHistory: s.rejectionHistory, interactionHistory: s.interactionHistory ?? [], searchHistory: s.searchHistory ?? [], learnedSignals };
}

/** A role as saved: its words tidied, and each preference kept only when set (unset follows My profile). */
const MAX_REMOVED_SKILLS = 60;
function roleFields(input: RoleInput) {
  return {
    title: input.title.trim(),
    query: input.query.trim(),
    goal: input.goal.trim(),
    ...(input.baseResume ? { baseResume: input.baseResume } : {}),
    ...(input.seniority ? { seniority: input.seniority } : {}),
    ...(input.skills?.length ? { skills: input.skills.slice(0, 60) } : {}),
    ...(input.preferredLocations?.length ? { preferredLocations: input.preferredLocations.slice(0, 10) } : {}),
    ...(input.workModes?.length ? { workModes: input.workModes } : {}),
    ...(input.minSalary ? { minSalary: input.minSalary } : {}),
    ...(input.skillsOwn ? { skillsOwn: true } : {}),
    ...(input.skillsRemoved?.length ? { skillsRemoved: input.skillsRemoved.slice(0, MAX_REMOVED_SKILLS) } : {}),
  };
}

export const useCareerStore = create<CareerState>()(
  persist(
    (set) => ({
      dna: EMPTY_DNA,
      onboarded: false,
      activity: [],
      upcoming: [],
      insights: [],
      notifications: [],
      plan: "free",
      reminded: [],
      skillUpHidden: [],
      hideSkillUp: (name) =>
        set((s) => {
          const key = name.trim().toLowerCase();
          const hidden = s.skillUpHidden ?? [];
          return key && !hidden.includes(key) ? { skillUpHidden: [...hidden, key].slice(-200) } : {};
        }),
      courseLessonsWatched: [],
      setCoursePrefs: (coursePrefs) => set({ coursePrefs }),
      recentCourseSearches: [],
      rememberCourseSearch: (text) =>
        set((s) => {
          const was = s.recentCourseSearches ?? [];
          const next = remembered(was, text, RECENT_COURSE_SEARCHES);
          return next === was || (next.length === was.length && next.every((x, i) => x === was[i])) ? {} : { recentCourseSearches: [...next] };
        }),
      forgetCourseSearch: (text) => set((s) => ({ recentCourseSearches: (s.recentCourseSearches ?? []).filter((x) => x !== text) })),
      markLessonWatched: (key) =>
        set((s) => {
          const seen = s.courseLessonsWatched ?? [];
          return seen.includes(key) ? {} : { courseLessonsWatched: [...seen, key].slice(-1000) };
        }),
      learningPath: [],
      setLearningPath: (slugs) => set({ learningPath: [...new Set(slugs)].slice(0, MAX_PATH) }),
      toggleLearningPath: (slug) => set((s) => ({ learningPath: togglePath(s.learningPath ?? [], slug), coursesPaused: (s.coursesPaused ?? []).filter((x) => x !== slug) })),
      coursesPaused: [],
      pauseCourse: (slug, on) => set((s) => ({ coursesPaused: [...(s.coursesPaused ?? []).filter((x) => x !== slug), ...(on ? [slug] : [])] })),
      setCourseLessons: (slug, watched, last) =>
        set((s) => {
          const courseLastLessons = { ...s.courseLastLessons };
          delete courseLastLessons[slug];
          if (last) courseLastLessons[slug] = last;
          return { courseLessonsWatched: [...(s.courseLessonsWatched ?? []).filter((k) => !k.startsWith(`${slug}/`)), ...watched].slice(-1000), courseLastLessons };
        }),
      courseLastLessons: {},
      leftLesson: (course, lesson, seconds) =>
        set((s) => {
          const last = s.courseLastLessons?.[course];
          const second = Math.max(0, Math.floor(seconds));
          // Moved on to another lesson since, perhaps in another tab: that one stands.
          if (last?.lesson !== lesson || (last.seconds ?? 0) === second) return {};
          return { courseLastLessons: { ...s.courseLastLessons, [course]: { lesson, at: new Date().toISOString(), ...(second ? { seconds: second } : {}) } } };
        }),
      openedLesson: (course, lesson) =>
        set((s) => {
          const was = s.courseLastLessons?.[course];
          // The same lesson again keeps the moment it was left at.
          const last = Object.entries({ ...s.courseLastLessons, [course]: { lesson, at: new Date().toISOString(), ...(was?.lesson === lesson && was.seconds ? { seconds: was.seconds } : {}) } });
          return { courseLastLessons: Object.fromEntries(last.sort(([, a], [, b]) => b.at.localeCompare(a.at)).slice(0, 100)), coursesPaused: (s.coursesPaused ?? []).filter((x) => x !== course) };
        }),
      skillUpSaved: [],
      saveSkillUp: (name, kind) =>
        set((s) => {
          const saved = s.skillUpSaved ?? [];
          if (!name.trim() || saved.some((x) => sameSkill(x.name, name))) return {};
          const now = new Date().toISOString();
          return { skillUpSaved: [...saved, { name: name.trim(), kind, level: 0 as const, savedAt: now, updatedAt: now }].slice(-50) };
        }),
      unsaveSkillUp: (name) => set((s) => ({ skillUpSaved: (s.skillUpSaved ?? []).filter((x) => !sameSkill(x.name, name)) })),
      setSkillUpLevel: (name, level) => set((s) => ({ skillUpSaved: (s.skillUpSaved ?? []).map((x) => (sameSkill(x.name, name) ? { ...x, level, updatedAt: new Date().toISOString() } : x)) })),
      restoreSkillUp: (name) => set((s) => ({ skillUpHidden: name ? (s.skillUpHidden ?? []).filter((k) => k !== name.trim().toLowerCase()) : [] })),
      mergeInbox: (inbox) =>
        set((s) => {
          const notifications = mergeNotifications(s.notifications, inbox.notifications);
          const reminded = mergeReminded(s.reminded, inbox.reminded);
          const same = (a: unknown[], b: unknown[]) => a.length === b.length && JSON.stringify(a) === JSON.stringify(b);
          return same(notifications, s.notifications) && same(reminded, s.reminded) ? {} : { notifications, reminded };
        }),
      markReminded: (id) => set((s) => ({ reminded: s.reminded.includes(id) ? s.reminded : [...s.reminded, id].slice(-200) })),
      rejectionHistory: [],
      dismissedSignals: [],
      learnedSignals: [],
      interactionHistory: [],
      searchHistory: [],
      recordRejection: (record) =>
        set((s) => {
          const rejectionHistory = [...s.rejectionHistory.filter((r) => r.jobId !== record.jobId), record].slice(-300);
          return relearn({ ...s, rejectionHistory });
        }),
      clearRejection: (jobId) => set((s) => relearn({ ...s, rejectionHistory: s.rejectionHistory.filter((r) => r.jobId !== jobId) })),
      recordInteraction: (record) =>
        set((s) => {
          const interactionHistory = [...(s.interactionHistory ?? []).filter((r) => !(r.jobId === record.jobId && r.kind === record.kind)), record].slice(-300);
          return relearn({ ...s, interactionHistory });
        }),
      clearInteraction: (jobId, kind) => set((s) => relearn({ ...s, interactionHistory: (s.interactionHistory ?? []).filter((r) => !(r.jobId === jobId && r.kind === kind)) })),
      recordSearch: (locations) =>
        set((s) => {
          const clean = locations.map((l) => l.trim()).filter(Boolean).slice(0, 6);
          if (!clean.length) return {};
          return relearn({ ...s, searchHistory: [...(s.searchHistory ?? []), { at: new Date().toISOString(), locations: clean }].slice(-100) });
        }),
      confirmLearnedSignal: (id) => set((s) => ({ learnedSignals: s.learnedSignals.map((sig) => (sig.id === id ? { ...sig, status: "confirmed" } : sig)) })),
      dismissLearnedSignal: (id) =>
        set((s) => {
          const dismissedSignals = s.dismissedSignals.includes(id) ? s.dismissedSignals : [...s.dismissedSignals, id].slice(-100);
          return { dismissedSignals, learnedSignals: s.learnedSignals.filter((sig) => sig.id !== id) };
        }),
      // A preference the candidate adds themselves is no longer something to learn.
      updateDNA: (patch) =>
        set((s) => {
          const dna = { ...s.dna, ...patch, updatedAt: new Date().toISOString() };
          return { dna, ...relearn({ ...s, dna }) };
        }),
      resumeTemplateId: undefined,
      setResumeTemplate: (id) => set({ resumeTemplateId: id }),
      savedResumes: [],
      baseResume: undefined,
      setBaseResume: (ref) => set({ baseResume: ref }),
      roles: [],
      addRole: (input) => {
        let added: CareerRole | null = null;
        set((s) => {
          if ((s.roles ?? []).length >= MAX_ROLES) return {};
          const at = new Date().toISOString();
          added = { ...roleFields(input), id: newId("role"), createdAt: at, updatedAt: at };
          return { roles: [...(s.roles ?? []), added] };
        });
        return added;
      },
      updateRole: (id, input) => set((s) => ({ roles: (s.roles ?? []).map((r) => (r.id === id ? { id: r.id, createdAt: r.createdAt, ...roleFields(input), updatedAt: new Date().toISOString() } : r)) })),
      removeRole: (id) => set((s) => ({ roles: (s.roles ?? []).filter((r) => r.id !== id) })),
      forgetResumeFile: (id) => set((s) => ({ baseResume: s.baseResume?.kind === "upload" && s.baseResume.id === id ? undefined : s.baseResume, roles: withoutResume(s.roles ?? [], { kind: "upload", id }) })),
      answerMemory: [],
      rememberAnswer: (key, value, question, confirmedAt) =>
        set((s) => ({
          answerMemory: [
            ...(s.answerMemory ?? []).filter((m) => !(m.key === key && (key !== "custom" || m.question === question))),
            { key, ...(key === "custom" && question ? { question: question.slice(0, 300) } : {}), value: value.trim().slice(0, 500), confirmedAt: confirmedAt ?? new Date().toISOString(), source: "USER_PROVIDED" as const },
          ].slice(-120),
        })),
      forgetAnswer: (key, question) => set((s) => ({ answerMemory: (s.answerMemory ?? []).filter((m) => !(m.key === key && (key !== "custom" || m.question === question))) })),
      saveResume: (r) => {
        const saved: SavedResume = { ...r, id: newId("res"), createdAt: new Date().toISOString() };
        set((s) => ({ savedResumes: [saved, ...s.savedResumes].slice(0, MAX_SAVED_RESUMES) }));
        return saved;
      },
      updateResume: (id, document, pageCount) => set((s) => ({ savedResumes: s.savedResumes.map((r) => (r.id === id ? { ...r, document, pageCount } : r)) })),
      renameResume: (id, name) => set((s) => ({ savedResumes: s.savedResumes.map((r) => (r.id === id ? { ...r, name: name.trim() || undefined } : r)) })),
      // Deleting the base résumé clears the choice; nothing else is promoted in its place.
      deleteResume: (id) => set((s) => ({ savedResumes: s.savedResumes.filter((r) => r.id !== id), baseResume: s.baseResume?.kind === "saved" && s.baseResume.id === id ? undefined : s.baseResume, roles: withoutResume(s.roles ?? [], { kind: "saved", id }) })),
      completeOnboarding: () => set({ onboarded: true }),
      addActivity: (item) => set((s) => ({ activity: [{ ...item, id: newId("act"), at: new Date().toISOString() }, ...s.activity].slice(0, 30) })),
      addUpcoming: (item) => set((s) => ({ upcoming: [...s.upcoming, { ...item, id: newId("up") }].sort((a, b) => a.at.localeCompare(b.at)) })),
      // A kind the candidate keeps out of the bell (Notifications & email) isn't added.
      notify: (n) => {
        if (keepsInBell(n.category)) set((s) => ({ notifications: addNotification(s.notifications, n, newId("ntf"), new Date().toISOString(), 50) }));
      },
      markReadLinkingTo: (href) =>
        set((s) => (s.notifications.some((n) => !n.read && n.href === href) ? { notifications: s.notifications.map((n) => (n.href === href ? { ...n, read: true } : n)) } : {})),
      markRead: (id) => set((s) => ({ notifications: s.notifications.map((n) => (id == null || n.id === id ? { ...n, read: true } : n)) })),
      setInsights: (insights) => set({ insights }),
    }),
    { name: "wj.career", storage: createRemoteStorage(), skipHydration: true, version: 1 },
  ),
);
