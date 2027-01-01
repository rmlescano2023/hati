import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './components/layout/Header';
import { NavTabs, type TabId } from './components/layout/NavTabs';
import navStyles from './components/layout/NavTabs.module.css';
import { PageShell } from './components/layout/PageShell';
import { SessionWorkspace } from './components/layout/SessionWorkspace';
import { SyncBanner } from './components/layout/SyncBanner';
import { NewSessionDialog } from './components/sessions/NewSessionDialog';
import { Button } from './components/shared/Button';
import { ConfirmDialog } from './components/shared/ConfirmDialog';
import { CloseIcon, PlusIcon } from './components/shared/icons';
import { useProfile } from './context/ProfileContext';
import { useSessionsStore } from './context/SessionsStoreContext';
import { HomePage } from './pages/HomePage';
import { HistoryPage } from './pages/HistoryPage';
import { HistoryDetailPage } from './pages/HistoryDetailPage';
import { CollectionPage } from './pages/CollectionPage';
import { ProfileDialog } from './components/profile/ProfileDialog';
import { OnboardingTour } from './components/onboarding/OnboardingTour';
import { OnboardingDialog } from './components/onboarding/OnboardingDialog';
import { TutorialsDialog, type Tutorial } from './components/onboarding/TutorialsDialog';
import { GuideOfferDialog } from './components/onboarding/GuideOfferDialog';
import { WhatsNewDialog } from './components/onboarding/WhatsNewDialog';
import { PracticeCollection } from './components/onboarding/guides/PracticeCollection';
import { PracticeExpenses } from './components/onboarding/guides/PracticeExpenses';
import { AddMeFlow } from './components/friends/AddMeFlow';
import { FriendsDialog } from './components/friends/FriendsDialog';
import { JoinFlow } from './components/join/JoinFlow';
import { JoinSessionDialog } from './components/join/JoinSessionDialog';
import { PlusMenu } from './components/layout/PlusMenu';
import { NotificationBell } from './components/notifications/NotificationBell';
import type { ScreenShape } from './components/onboarding/steps';
import { finishSoaJobs } from './hooks/useFinishSoa';
import { useInvites } from './hooks/useInvites';
import { useOnboarding } from './hooks/useOnboarding';
import { usePhoneWidth } from './hooks/usePhoneWidth';
import { guideOfferDue, type Guide } from './lib/guideOffer';
import { whatsNewNotes } from './lib/whatsNew';
import { buildCollection, everyLinePaid, waitingForMeCount } from './lib/collection';
import { runFinishSoa } from './lib/finishSoa';
import { sortNames } from './lib/format';
import { notificationTarget } from './lib/notifications';
import { isPracticeId } from './lib/practiceId';
import { decidePop, failedCreateBy, fixScreen, releaseBy } from './lib/historyNav';
import {
  entryFor,
  parsePath,
  readEntry,
  samePlace,
  screenId,
  screenToPath,
  type RealScreen,
} from './lib/route';
import { joinFlowReady, joinFlowStarts, joinOffered } from './lib/joinedSessions';
import {
  clearFriend,
  peekFriend,
  resumeAfterName,
  type AfterName,
  type FriendsEntry,
} from './lib/friendLink';
import { browserStorage, clearJoin, inviteUrl, peekJoin } from './lib/joinLink';
import { showsEmptyState } from './lib/writeQueue';
import type { PaidByPicks } from './lib/staging';
import type { NotificationItem, PayTo, Session } from './types';
import { downloadSoa } from './pdf/downloadSoa';
import styles from './App.module.css';

/**
 * A guide's practice screen, in place of the real one (BR-TG18). `back` is where it ends
 * (BR-TG20); `via` is how it started, so focus can go back to "?" (AC-TG4.1).
 */
type PracticeScreen = { kind: 'practice'; guide: Guide; back: RealScreen; via: 'help' | 'menu' };
type Screen = RealScreen | PracticeScreen;

/** The three screens that sit under a top-level tab and keep the tab bar. */
const TOP_LEVEL = new Set<Screen['kind']>(['home', 'collection', 'history']);

/**
 * The ids of the controls that open "New Collection", so focus can go back to the one that did
 * once the dialogs end without landing. By id because the control may be a new element by then.
 */
const PLUS_ID = 'new-session-plus';
const NAV_JOIN_ID = 'nav-join';
const COLLECTION_JOIN_ID = 'collection-join';
type JoinOpener = typeof PLUS_ID | typeof NAV_JOIN_ID | typeof COLLECTION_JOIN_ID;

/** The real screen on view: the practice screen stands in for the one it will end on (BR-TG20). */
const realOf = (screen: Screen): RealScreen => (screen.kind === 'practice' ? screen.back : screen);

/**
 * Records a screen in the browser's history, as a new Back step or in place of the current entry.
 * A push or a replace carries no query and no `#` (AC-BH5.1).
 */
function writeEntry(
  screen: RealScreen,
  idx: number,
  mode: 'push' | 'replace',
  owner?: 'tour' | 'guide',
) {
  const state = entryFor(screen, idx, owner);
  const path = screenToPath(screen);
  if (mode === 'push') window.history.pushState(state, '', path);
  else window.history.replaceState(state, '', path);
}

/**
 * The screen this load opens on, and the history index it sits at. It runs once signed in,
 * because `App` mounts under `<SignedIn>`, and stamps the entry so Back and Forward can tell
 * Hati's entries from anything else.
 */
function startEntry(): { screen: RealScreen; idx: number } {
  // Back lands at the top of the screen; restoring the scroll is later work (OA-Q7).
  window.history.scrollRestoration = 'manual';
  const entry = readEntry(window.history.state);
  const path = window.location.pathname;
  // A reload keeps what the path can't (History detail's back), but only for the same address.
  const screen = (entry && screenToPath(entry.screen) === path ? entry.screen : null) ??
    parsePath(path) ?? { kind: 'home' };
  const idx = entry?.idx ?? 0;
  // Stamps this entry, writes the canonical path, keeps any query and drops Clerk's leftover hash
  // (BR-BH20). An entry's `owner` is dropped: a reload ends any tutorial.
  window.history.replaceState(
    entryFor(screen, idx),
    '',
    screenToPath(screen) + window.location.search,
  );
  return { screen, idx };
}

export default function App() {
  const { sessions, createSession, deleteSession, recordOpen, sync } = useSessionsStore();
  const profile = useProfile();
  const { getLink } = useInvites();
  // The SOA's invite link, fetched fresh at each export so it's never one a reset has replaced
  // (BR-Q2). It lives here rather than in History detail because the request needs Clerk, which
  // App always runs under.
  const inviteUrlFor = useCallback(
    async (sessionId: string) => {
      const link = await getLink(sessionId, false);
      return link ? inviteUrl(window.location.origin, link.token) : null;
    },
    [getLink],
  );
  // Finishing a session downloads its SOA, with the invite QR once the close has saved. It starts
  // here rather than in Summary because Summary unmounts as the app moves on, and the invite
  // request needs Clerk. The screen it lands on reads the job's progress.
  const startFinishSoa = useCallback(
    (
      session: Session,
      closeSaved: Promise<boolean>,
      dueDate: string | null,
      payTo: PayTo | null,
    ) => {
      finishSoaJobs.start(session.id, () =>
        runFinishSoa({
          needsLink: !isPracticeId(session.id) && !everyLinePaid(session),
          closeSaved,
          getInviteUrl: () => inviteUrlFor(session.id),
          download: async (inviteUrl) => {
            try {
              await downloadSoa({
                members: sortNames(session.members),
                records: session.records,
                name: session.name,
                // The date `closeSession` stamps, so a later card export has the same name.
                fileNameSuffix: new Date().toISOString().slice(0, 10),
                inviteUrl,
                // From the dialog, because `session` is the copy from before the close and has
                // no date yet.
                dueDate,
                // The same, and the same list the finishing save stores (BR-PD6).
                payTo,
              });
            } catch (err) {
              if (import.meta.env.DEV) console.warn('soa: could not create the PDF at finish', err);
              throw err;
            }
          },
        }),
      );
    },
    [inviteUrlFor],
  );
  const [start] = useState(startEntry);
  const [screen, setScreen] = useState<Screen>(start.screen);
  /** The index of the entry on view, and the highest this tab has written or seen. */
  const cur = useRef(start.idx);
  const top = useRef(start.idx);
  // Read by callbacks that outlive a render, so they see the screen as it is now.
  const screenRef = useRef(screen);
  screenRef.current = screen;
  /**
   * The history entry a running tour or guide holds, and the path of the entry under it. The
   * tutorial's start is one Back step, which ends it (BR-BH21).
   */
  const owned = useRef<{ owner: 'tour' | 'guide'; idx: number; below: string } | null>(null);
  /** The idx a traversal this app started is heading to, and the screen to record once it lands. */
  const expecting = useRef<{ idx: number; then: RealScreen | null } | null>(null);
  /**
   * Gives a starting tutorial its entry: a new one, or, when another tutorial is running, the one
   * that has. `at` is the screen the entry carries, which is never a practice screen.
   */
  const startTutorialEntry = (owner: 'tour' | 'guide', at: RealScreen) => {
    const o = owned.current;
    if (o) {
      owned.current = { ...o, owner };
      writeEntry(at, o.idx, 'replace', owner);
      return;
    }
    owned.current = {
      owner,
      idx: cur.current + 1,
      below: screenToPath(realOf(screenRef.current)),
    };
    top.current = cur.current += 1;
    writeEntry(at, cur.current, 'push', owner);
  };
  /**
   * Uses up the tutorial's entry once it has ended at `end`: going back when it ended where it
   * started, so a later Back goes to the screen before, and otherwise making it the end screen,
   * so Back from there goes to where the tutorial started (AC-BH10.2, AC-BH10.5, AC-BH10.6).
   */
  const releaseTutorial = (end: RealScreen) => {
    const o = owned.current;
    owned.current = null;
    if (!o) return;
    if (releaseBy(o.below, end) === 'back') {
      expecting.current = { idx: o.idx - 1, then: null };
      window.history.back();
    } else writeEntry(end, o.idx, 'replace');
  };
  /**
   * A screen that names a session waits for the first load before it is trusted: it may name a
   * finished session, a draft or one that isn't there (BR-BH15, BR-BH16).
   */
  const [settling, setSettling] = useState(screenId(start.screen) !== null);
  /** Set when the load changed the screen, so the entry is rewritten to match once it has rendered. */
  const fixPending = useRef(false);
  /** Remounts Collection when a join lands while it is already up, the one same-screen arrival. */
  const [collectionMount, setCollectionMount] = useState(0);
  /** The invite link waiting to be checked, from `main.tsx`'s stash; `started` once its flow is on screen. */
  const [join, setJoin] = useState<{
    raw: string;
    started: boolean;
    /** From the stash, so ending the flow uses the stash up. The paste dialog's flow never touches it. */
    stashed: boolean;
    /** Set when the flow began in "New Collection": the control to give focus back to if it ends without landing. */
    returnTo?: JoinOpener;
    /** The member a friend's invitation named, preselected in the pick (AC-F2.16). */
    member?: string;
  } | null>(() => {
    // A pure read, so StrictMode's second run of this initialiser is harmless. The stash is
    // cleared when the flow ends, not when it starts, so a reload, a sign-in redirect or a closed
    // tab before then brings the flow back within the hour (AC-5.3 as amended).
    const raw = peekJoin(browserStorage(), Date.now());
    return raw === null ? null : { raw, started: false, stashed: true };
  });
  /** "New Collection" is open, with the control to give focus back to when it ends without landing. */
  const [joinPaste, setJoinPaste] = useState<{ returnTo: JoinOpener } | null>(null);
  /**
   * Someone's add-me link waiting to be checked, from `main.tsx`'s stash; `started` once its dialog
   * is on screen. It is stashed only when no invite link came with it, so the two never compete.
   */
  const [addMe, setAddMe] = useState<{ raw: string; started: boolean } | null>(() => {
    // A pure read, as the join's is: the stash is cleared when the flow ends (AC-F4.19).
    const raw = peekFriend(browserStorage(), Date.now());
    return raw === null ? null : { raw, started: false };
  });
  // The paste dialog is a join prompt too, and so is the add-me dialog, so everything that waits
  // for the invite flow waits for both: the visit has one prompt (S21).
  const joinActive = join !== null || joinPaste !== null || addMe !== null;
  /** What a screen reader hears for something that must outlive the component that caused it. */
  const [announcement, setAnnouncement] = useState('');
  /** Whether the New Session prompt is open. */
  const [naming, setNaming] = useState(false);
  /** Whether the profile name dialog is open. */
  const [profileOpen, setProfileOpen] = useState(false);
  /** Whether the Friends page is open. */
  const [friendsOpen, setFriendsOpen] = useState(false);
  // Where to carry on once Profile closes with a name saved, from a "set your name first" step.
  const [afterName, setAfterName] = useState<AfterName | null>(null);
  const [friendsEntry, setFriendsEntry] = useState<FriendsEntry>(null);
  /** Whether the Tutorials dialog is open. */
  const [tutorialsOpen, setTutorialsOpen] = useState(false);
  /** Remounts the practice when a guide is started again from inside one (BR-TG26). */
  const [guideKey, setGuideKey] = useState(0);
  /** What there is to lose on the open session's Expenses tab, reported by the workspace; else null. */
  const [unsavedNote, setUnsavedNote] = useState<string | null>(null);
  /**
   * The same note, kept where an effect can read it in the render it was reported in. The
   * workspace reports it from an effect, so on the render that arrives at Expenses through
   * Breakdown's Edit the state above is still null, and only this is current.
   */
  const unsavedRef = useRef<string | null>(null);
  const reportUnsaved = useCallback((note: string | null) => {
    unsavedRef.current = note;
    setUnsavedNote(note);
  }, []);
  /** What waits on the "Leave without saving?" answer: a tutorial, or a Back or Forward. */
  const [pendingLeave, setPendingLeave] = useState<
    | { kind: 'tutorial'; tutorial: Tutorial; via: 'help' | 'menu'; mark: boolean }
    | { kind: 'history'; delta: number }
    | { kind: 'screen'; to: RealScreen }
    | null
  >(null);
  /** Set once the answer to a Back or Forward is Discard, so the move that follows isn't asked again. */
  const bypass = useRef(false);
  /** Set when a guide that started from "?" ends, so focus goes back to it. */
  const focusHelp = useRef(false);
  /**
   * The Paid By pick each session's Expenses tab last used, by session id (app-fixes item 3).
   * Held here so it outlives the workspace and Back to Home, and in memory only, so a reload
   * forgets it. A Map, never replaced, because only the Expenses card reads it, and only as it
   * mounts.
   */
  const [paidByPicks] = useState<PaidByPicks>(() => new Map());
  const {
    shouldRun: firstLogin,
    markSeen,
    whatsNewDue,
    whatsNewSeen,
    markWhatsNewSeen,
    guideSeen,
    markGuideSeen,
  } = useOnboarding();
  /** The once-only offer on screen, or a dev preview of one, which writes nothing (US-TG14). */
  const [offer, setOffer] = useState<{ guide: Guide; preview: boolean } | null>(null);
  /** Collection has loaded, and "Already settled?" is neither due nor asked this visit, as the page reports. */
  const [collectionClear, setCollectionClear] = useState(false);
  /** Whether the tour that just ended was a replay or a preview, which "You're all set!" must not mark (BR-TG28). */
  const finishedPreview = useRef(false);

  /**
   * Onboarding is a small sequence rather than a flag: the offer, the tour
   * itself, then the sign-off. Only 'running' puts the tour on screen.
   */
  const [phase, setPhase] = useState<'off' | 'intro' | 'running' | 'done'>('off');
  /**
   * Shows `next` and records it in the browser's history: a new Back step, or in place of the
   * current entry. Nothing the first-run tour does touches the address (BR-BH22).
   */
  const navigate = (next: RealScreen, mode: 'push' | 'replace') => {
    setScreen(next);
    setSettling(false);
    if (phase === 'running') return;
    // The state already on screen adds no Back step (BR-BH2).
    const push = mode === 'push' && !samePlace(next, realOf(screenRef.current));
    screenRef.current = next;
    if (push) top.current = cur.current += 1;
    writeEntry(next, cur.current, push ? 'push' : 'replace');
  };

  /**
   * Dev-only: the seen version a "Preview What's new" choice previews as, or null when no preview
   * is open. It shows "What's new" even if it was already seen. Closing a preview never writes the
   * marker. "Seen nothing" is 0, so every check on this compares with null, never its truthiness.
   */
  const [whatsNewPreview, setWhatsNewPreview] = useState<number | null>(null);
  // A returning account sees it once, on whatever screen the app opens to. It
  // waits out the welcome and the tour, which a new account gets instead (BR-W5).
  // A guide is never interrupted (BR-TG10), so a due one opens once the guide has ended.
  // It waits out the join flow too, which is the visit's one prompt (BR-G1).
  const whatsNewOpen =
    phase === 'off' &&
    screen.kind !== 'practice' &&
    offer === null &&
    !joinActive &&
    (whatsNewDue || whatsNewPreview !== null);
  const closeWhatsNew = () => {
    if (whatsNewPreview !== null) setWhatsNewPreview(null);
    else markWhatsNewSeen();
  };

  // A visit is one arrival on a screen or a session's tab (requirements section 3). It's counted
  // rather than keyed, so leaving Collection and coming back is a new visit.
  const visitKey =
    screen.kind === 'session' ? `session:${screen.sessionId}:${screen.tab}` : screen.kind;
  const [visit, setVisit] = useState({ key: visitKey, n: 0 });
  if (visit.key !== visitKey) setVisit({ key: visitKey, n: visit.n + 1 });
  /** The visit a one-time prompt last showed on: no offer follows one on the same visit (BR-TG8). */
  const [promptedVisit, setPromptedVisit] = useState(-1);
  // The join flow is its visit's one-time prompt too, so no guide offer opens on it (BR-G3).
  const promptShowing = phase !== 'off' || whatsNewOpen || joinActive;
  if (promptShowing && promptedVisit !== visit.n) setPromptedVisit(visit.n);
  /**
   * The visit that had unsaved work on Expenses at any point, which is how a visit through
   * Breakdown's Edit looks. It stays set when the edit ends, so saving it doesn't open the offer
   * mid-visit (AC-TG9.5).
   */
  const [unsavedVisit, setUnsavedVisit] = useState(-1);
  if (unsavedNote !== null && unsavedVisit !== visit.n) setUnsavedVisit(visit.n);

  const offerDue = guideOfferDue({
    tab:
      screen.kind === 'session' && screen.tab === 'expenses'
        ? 'expenses'
        : screen.kind === 'collection'
          ? 'collection'
          : null,
    seen: guideSeen,
    prompted: promptShowing || promptedVisit === visit.n,
    dialogOpen:
      profileOpen ||
      friendsOpen ||
      tutorialsOpen ||
      naming ||
      pendingLeave !== null ||
      offer !== null,
    unsaved: unsavedNote !== null || unsavedVisit === visit.n,
    collectionClear,
  });
  useEffect(() => {
    if (offerDue === null) return;
    // The workspace's report arrives in a child effect of this same commit, so the note in state
    // may be a render behind. The ref isn't.
    if (unsavedRef.current !== null) {
      setUnsavedVisit(visit.n);
      return;
    }
    // A dialog a page opened itself (Remove member, Clear All, Undo) counts as open too (BR-TG8).
    if (document.querySelector('dialog[open]')) return;
    setOffer({ guide: offerDue, preview: false });
  }, [offerDue, visit.n]);

  // The offer opens as soon as we know this is a first login, and only then —
  // the guard keeps a later state change from reopening a finished sequence. A pending invite goes
  // first: the welcome is held, not lost, and opens when the join flow closes, on the screen it
  // landed on (BR-G1, BR-G2).
  useEffect(() => {
    if (firstLogin && !joinActive) setPhase((current) => (current === 'off' ? 'intro' : current));
  }, [firstLogin, joinActive]);

  // The join flow starts as soon as the signed-in app is up and nothing else is open. Its outcome
  // waits for the first load inside `JoinFlow` (BR-G1).
  useEffect(() => {
    if (join === null || join.started) return;
    if (joinFlowStarts({ pending: true, phase, practice: screen.kind === 'practice' })) {
      setJoin({ ...join, started: true });
    }
  }, [join, phase, screen.kind]);

  // The add-me dialog starts once nothing else is open and no invite flow is: the tour, a guide
  // and the join flow all go first (AC-F4.20, AC-F4.21).
  useEffect(() => {
    if (addMe === null || addMe.started || join !== null || joinPaste !== null) return;
    if (joinFlowStarts({ pending: true, phase, practice: screen.kind === 'practice' })) {
      setAddMe({ ...addMe, started: true });
    }
  }, [addMe, join, joinPaste, phase, screen.kind]);

  // Profile closed: resume only if a name was saved (the name is stored before the dialog closes),
  // and either way the pending resume is spent.
  useEffect(() => {
    if (afterName === null || profileOpen) return;
    const next = resumeAfterName(afterName, profile.displayName);
    setAfterName(null);
    if (next?.kind === 'link') setAddMe({ raw: next.raw, started: true });
    else if (next?.kind === 'friends') {
      setFriendsEntry(next.adding);
      setFriendsOpen(true);
    }
  }, [afterName, profileOpen, profile.displayName]);

  /** Ends the add-me dialog, using the link up whatever it came to. */
  const closeAddMe = (result?: {
    announce?: string;
    openFriends?: boolean;
    openProfile?: true;
  }) => {
    if (addMe) clearFriend(browserStorage(), addMe.raw);
    setAddMe(null);
    if (result?.announce) setAnnouncement(result.announce);
    if (result?.openFriends) setFriendsOpen(true);
    if (result?.openProfile) {
      if (addMe) setAfterName({ kind: 'link', raw: addMe.raw });
      setProfileOpen(true);
    }
  };

  /**
   * Ends the join flow. Null stays where the user is (Cancel, Close, OK and Escape). Otherwise it
   * lands on Collection with the session open, which is what opens the card and scrolls to it.
   */
  const closeJoin = (
    to: { openSessionId: string; announce?: string; arrival?: 'finish' | 'join' | 'open' } | null,
  ) => {
    // The flow has ended, whatever it came to, so the link is used up (AC-5.3).
    if (join?.stashed) clearJoin(browserStorage(), join.raw);
    // A join that began in "New Collection" gives focus back to the control it was opened from.
    if (to === null && join?.returnTo) focusAfterJoin.current = join.returnTo;
    setJoin(null);
    if (to === null) return;
    window.scrollTo(0, 0);
    // The landing visit is the join flow's too, so the Collection guide's offer can't open on it
    // (BR-G3). Landing from Home starts a new visit; landing on Collection again doesn't.
    setPromptedVisit(screen.kind === 'collection' ? visit.n : visit.n + 1);
    navigate({ kind: 'collection', openSessionId: to.openSessionId, arrival: to.arrival }, 'push');
    // A join that lands while Collection is already up is the one same-screen arrival, so the
    // page starts again to land on the new card. Every other move keeps it mounted.
    setCollectionMount((m) => m + 1);
    if (to.announce) setAnnouncement(to.announce);
  };

  /**
   * Lands on a screen the way a join does: at the top, as a new Back step, and with Collection
   * started again when it is already up, so a tap lands on the card.
   */
  const goTo = (to: RealScreen) => {
    window.scrollTo(0, 0);
    navigate(to, 'push');
    setCollectionMount((m) => m + 1);
  };

  /**
   * Where a tap on a notification goes. False keeps the panel open, which then says the session
   * isn't there any more (AC-F2.15). Unsaved Expenses work is asked about first, as it is before a
   * tutorial.
   */
  const openFromNotification = (item: NotificationItem): boolean => {
    const target = notificationTarget(item);
    switch (target.kind) {
      case 'session': {
        if (!sessions.some((s) => s.id === target.sessionId)) return false;
        const to: RealScreen = {
          kind: 'collection',
          openSessionId: target.sessionId,
          arrival: 'open',
        };
        if (screen.kind === 'session' && unsavedNote !== null) {
          setPendingLeave({ kind: 'screen', to });
        } else goTo(to);
        return true;
      }
      case 'friends':
        setFriendsOpen(true);
        return true;
      case 'join':
        setJoin({ raw: target.token, started: true, stashed: false, member: target.member });
        return true;
    }
  };

  /** The control to focus once "New Collection" and any join flow it started have closed without landing. */
  const focusAfterJoin = useRef<JoinOpener | null>(null);
  // By id and in an effect, because the browser's own focus return can't be relied on here: a menu
  // item is gone by then, and the opener may be a new element, since the nav and empty-state Join
  // controls are hidden while an invite flow is open. This runs after the dialogs have unmounted.
  useEffect(() => {
    const id = focusAfterJoin.current;
    if (id === null || joinPaste !== null || join !== null) return;
    focusAfterJoin.current = null;
    document.getElementById(id)?.focus();
  }, [join, joinPaste]);

  /**
   * The session the tour asked the user to create, so it can be cleared up
   * afterwards — onboarding should not leave a session nobody meant to make.
   */
  const tourSession = useRef<string | null>(null);
  /** The tour's session, waiting to be kept or removed once the tour has ended. */
  const [tourCleanup, setTourCleanup] = useState<string | null>(null);

  /**
   * A tour started from the Preview Tour button (dev only) or from Tutorials → App overview,
   * rather than from the account flag. It skips the offer, and its ending is not written back
   * to the account, so an already-onboarded user can rerun it freely. The key remounts the
   * tour, which otherwise keeps its step from the last run.
   */
  const previewing = useRef(false);
  const [tourKey, setTourKey] = useState(0);
  const previewTour = () => {
    previewing.current = true;
    setTourKey((k) => k + 1);
    startTutorialEntry('tour', { kind: 'home' });
    setScreen({ kind: 'home' });
    setPhase('running');
  };

  const openSession = (sessionId: string) =>
    navigate({ kind: 'session', sessionId, tab: 'expenses' }, 'push');
  // A card picked on Home is the one deliberate open (section 4 of the
  // requirements). The tour's own navigation never records one (BR-14).
  const openFromHome = (sessionId: string) => {
    if (phase !== 'running') recordOpen(sessionId);
    openSession(sessionId);
  };
  const startSession = (name: string | null) => {
    // If the create fails before anything is entered, the session is taken off
    // the screen, so leave it for Home rather than for "Session not found". The
    // tour keeps its session as it is, since it narrates the screen it is on.
    // Where it was made from and the entry it got, so a failure can go back to that entry.
    const from = realOf(screenRef.current);
    let at = -1;
    const id = createSession(
      name,
      phase === 'running'
        ? undefined
        : () => {
            const shown = screenRef.current;
            if (shown.kind !== 'session' || shown.sessionId !== id) return;
            if (failedCreateBy(from) === 'back' && cur.current === at) {
              // The failed session's entry becomes Home before going back, so Forward doesn't
              // lead to it, and Home isn't left in two entries side by side.
              screenRef.current = { kind: 'home' };
              setScreen({ kind: 'home' });
              writeEntry({ kind: 'home' }, at, 'replace');
              expecting.current = { idx: at - 1, then: null };
              window.history.back();
            } else navigate({ kind: 'home' }, 'replace');
          },
    );
    if (phase === 'running' && tourSession.current === null) tourSession.current = id;
    openSession(id);
    at = cur.current;
  };
  // The tour narrates one tap on the highlighted button; a prompt in the middle
  // of it would be a step the tour knows nothing about.
  const newSession = () => (phase === 'running' ? startSession(null) : setNaming(true));

  const endTour = useCallback(
    (completed: boolean) => {
      const id = tourSession.current;
      tourSession.current = null;
      finishedPreview.current = previewing.current;
      if (previewing.current) previewing.current = false;
      else markSeen();

      // A rename box still open as the tour ends saves on blur, but iOS Safari
      // does not blur it when Skip is tapped. Blurring here makes that save
      // land first, and the session is judged below only once it has.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      if (id !== null) setTourCleanup(id);

      // Whichever way it ended, do not leave them inside a session the tour
      // opened — and finishing it earns a welcome.
      setScreen({ kind: 'home' });
      setPhase(completed ? 'done' : 'off');
    },
    [markSeen],
  );

  /** Maybe later or Escape: for a new account it declines the Expenses offer; a replay writes nothing. */
  const laterAfterTour = () => {
    setPhase('off');
    if (!finishedPreview.current) markGuideSeen('expenses');
  };

  /**
   * Starts a tutorial from "?" or from the Tutorials dialog. Unsaved work on the Expenses tab
   * asks first, as leaving the tab does (BR-TG6, AC-TG5.5).
   */
  const startTutorial = (tutorial: Tutorial, via: 'help' | 'menu', mark = true) => {
    if (screen.kind === 'session' && unsavedNote !== null) {
      setPendingLeave({ kind: 'tutorial', tutorial, via, mark });
    } else launch(tutorial, via, mark);
  };

  const launch = (tutorial: Tutorial, via: 'help' | 'menu', mark = true) => {
    // A tutorial chosen during the first-run tour ends it as Skip does (BR-TG27).
    if (phase === 'running') endTour(false);
    if (tutorial === 'overview') {
      previewTour();
      return;
    }
    // Starting a guide from any way in uses up its once-only offer (BR-TG5). Previews and replays don't.
    if (mark) markGuideSeen(tutorial);
    window.scrollTo(0, 0);
    setGuideKey((k) => k + 1);
    // A guide started from the tour starts on Home, because ending the tour has just put the app
    // there; otherwise it starts on the screen on view.
    startTutorialEntry('guide', phase === 'running' ? { kind: 'home' } : realOf(screen));
    // Restarting during a guide keeps the first origin (BR-TG26), and may switch guides.
    setScreen((s) =>
      s.kind === 'practice'
        ? { ...s, guide: tutorial }
        : { kind: 'practice', guide: tutorial, back: s, via },
    );
  };

  /**
   * Where a guide ends: its origin for Skip, Escape and Done, Home for Back to Home, and Home too
   * when the origin's session was deleted on another device meanwhile (BR-TG20).
   */
  const guideEnd = (practice: PracticeScreen, to: 'origin' | 'home') => {
    const { back } = practice;
    const gone = back.kind === 'session' && !sessions.some((s) => s.id === back.sessionId);
    const end: RealScreen = to === 'home' || gone ? { kind: 'home' } : back;
    return { end, gone };
  };

  /**
   * Skip, Escape and Done return to the origin; Back to Home goes Home (BR-TG20, BR-TG21). It
   * returns the screen it ended on, or null when no guide was running.
   */
  const endGuide = (to: 'origin' | 'home'): RealScreen | null => {
    if (screen.kind !== 'practice') return null;
    const { via } = screen;
    const { end, gone } = guideEnd(screen, to);
    window.scrollTo(0, 0);
    setScreen(end);
    focusHelp.current = to === 'origin' && !gone && via === 'help';
    return end;
  };

  const endGuideAndRelease = (to: 'origin' | 'home') => {
    const end = endGuide(to);
    if (end) releaseTutorial(end);
  };

  // After returning through "?", focus goes back to it (AC-TG4.1). The workspace has
  // committed by the time this runs, since a child's DOM is in place before its parent's effects.
  useEffect(() => {
    if (!focusHelp.current) return;
    const id =
      screen.kind === 'session'
        ? 'workspace-help'
        : screen.kind === 'collection'
          ? 'collection-help'
          : null;
    if (id === null) return;
    focusHelp.current = false;
    document.getElementById(id)?.focus();
  }, [screen]);

  // Keep the tour's session if they actually put something in it — silently
  // deleting what someone typed is worse than leaving a session behind. Run as
  // an effect rather than inside endTour so it reads the sessions after any
  // name saved as the tour ended, not the ones endTour was created with.
  useEffect(() => {
    if (tourCleanup === null) return;
    setTourCleanup(null);
    const created = sessions.find((s) => s.id === tourCleanup);
    const untouched =
      created &&
      created.members.length === 0 &&
      created.records.length === 0 &&
      created.name === null;
    if (untouched) deleteSession(tourCleanup);
  }, [tourCleanup, sessions, deleteSession]);

  /**
   * Where the tour sends the app when Next or Back is pressed. A session step
   * needs a session to exist, so the first one creates it — and every later
   * one reuses it, including on the way back in, so stepping backwards over
   * the workspace boundary cannot leave a second session behind.
   */
  const tourNavigate = useCallback(
    (shape: ScreenShape) => {
      if (shape.kind !== 'session') {
        setScreen({ kind: shape.kind });
        return;
      }
      if (screen.kind === 'session') {
        setScreen({ ...screen, tab: shape.tab });
        return;
      }
      // Kept out of the state updater: creating a session is a real write, and
      // React is free to run an updater more than once.
      const id = tourSession.current ?? createSession();
      tourSession.current = id;
      setScreen({ kind: 'session', sessionId: id, tab: shape.tab });
    },
    [createSession, screen],
  );

  // An empty Home carries the action in its own empty state, so the nav row
  // drops it there rather than offering the same button twice. While the load
  // has failed Home shows no empty state, so the nav row keeps the action.
  const homeIsEmpty = showsEmptyState(
    sync.loaded,
    sessions.filter((s) => s.status === 'draft').length,
  );
  const showNewSession = !(screen.kind === 'home' && homeIsEmpty);
  // The same for Collection: with no finished session at all, its empty state carries New
  // Collection, so the desktop nav slot drops it. Every finished session is a card in one of the
  // page's three groups, so "Nothing to collect yet" shows exactly when there are none. "All
  // settled" keeps the nav button, as its empty state has none. The phone bar keeps New, because
  // it also offers Session.
  const collectionIsEmpty = showsEmptyState(
    sync.loaded,
    sessions.filter((s) => s.status === 'closed').length,
  );

  // CSS decides which nav-slot control is visible at each width; this decides what the phone + means
  // (its name, its popup state, whether a tap opens the menu), which CSS can't set. It reads the same
  // query the stylesheets use. Above the loading return because hooks can't follow it.
  const phone = usePhoneWidth();
  const joinAvailable = joinOffered({
    loaded: sync.loaded,
    profileStatus: profile.status,
    phase,
    practice: screen.kind === 'practice',
    joinOpen: join !== null,
  });
  const plusOpensMenu = phone && joinAvailable;
  /** The tab the phone + menu is open on, or null when it's closed. */
  const [plusMenu, setPlusMenu] = useState<Screen['kind'] | null>(null);
  // It closes when the tab changes, the window leaves phone width, or joining stops being offered:
  // the tour starting, an invite flow opening.
  if (plusMenu !== null && (plusMenu !== screen.kind || !plusOpensMenu)) setPlusMenu(null);

  const focusPlus = () => document.getElementById(PLUS_ID)?.focus();
  const openJoin = (returnTo: JoinOpener) => {
    setPlusMenu(null);
    setJoinPaste({ returnTo });
  };

  // Claims waiting for this account's answer, from the same cards Collection shows. Hidden during
  // the first-run tour, whose step spotlights that tab, and while the profile is loading, because
  // without it the organizer's own lines can't be placed.
  const waitingCount = useMemo(
    () =>
      profile.status === 'ready' && phase !== 'running'
        ? waitingForMeCount(buildCollection(sessions, profile))
        : 0,
    [sessions, profile, phase],
  );

  const nav = !TOP_LEVEL.has(screen.kind) ? null : (
    <>
      <NavTabs
        active={screen.kind as TabId}
        onChange={(tab) => navigate({ kind: tab }, 'push')}
        counts={{ collection: waitingCount }}
        // The phone bar stays expanded while the tour points at it, and while New's menu is open
        // above it (BR-7, BR-11).
        keepExpanded={phase === 'running' || plusMenu !== null}
        actions={
          <>
            {showNewSession && (
              // One mounted element at every width, so the tour's new-session target is never
              // remounted or duplicated: "+ New Session" on desktop Home (hidden by CSS on desktop
              // Collection and History), and the tab bar's last item, New, on a phone.
              <Button
                variant="primary"
                id={PLUS_ID}
                className={`${navStyles.newItem} ${screen.kind === 'home' ? '' : styles.phoneOnly}`}
                aria-label={plusOpensMenu ? 'New session or collection' : 'New Session'}
                aria-haspopup={plusOpensMenu ? 'menu' : undefined}
                aria-expanded={plusOpensMenu ? plusMenu !== null : undefined}
                aria-controls={plusMenu !== null ? 'plus-menu' : undefined}
                data-tour="new-session"
                onClick={
                  plusOpensMenu
                    ? () => setPlusMenu((m) => (m === null ? screen.kind : null))
                    : newSession
                }
              >
                {/* The icons show only on a phone (.tabIcon); × while the menu is open. */}
                {plusMenu !== null ? (
                  <CloseIcon className={navStyles.tabIcon} />
                ) : (
                  <PlusIcon className={navStyles.tabIcon} />
                )}
                <span className={navStyles.newWide}>+ New Session</span>
                <span className={navStyles.newShort}>New</span>
              </Button>
            )}
            {screen.kind === 'collection' && joinAvailable && !collectionIsEmpty && (
              <Button
                variant="primary"
                id={NAV_JOIN_ID}
                className={styles.desktopOnly}
                onClick={() => openJoin(NAV_JOIN_ID)}
              >
                + New Collection
              </Button>
            )}
          </>
        }
      />
      {/* After the tab bar, not inside it: on a phone the bar is a fixed stacking context, and
          inside it the menu's backdrop would sit over the tabs it must leave tappable. */}
      {plusMenu !== null && (
        <PlusMenu
          toggleId={PLUS_ID}
          onClose={(refocus) => {
            setPlusMenu(null);
            if (refocus) focusPlus();
          }}
          onNew={() => {
            // Focus goes to New first, so the dialog's close hands focus back to it rather than
            // to the menu item, which is gone by then.
            focusPlus();
            setPlusMenu(null);
            setNaming(true);
          }}
          onJoin={() => {
            focusPlus();
            openJoin(PLUS_ID);
          }}
        />
      )}
    </>
  );

  /**
   * Back and Forward. The decision is one pure function; this applies it. It's a ref assigned
   * while rendering so the one listener always sees the latest state.
   */
  const onPop = useRef<(event: PopStateEvent) => void>(() => {});
  onPop.current = (event) => {
    const real = realOf(screenRef.current);
    const o = owned.current;
    // Where a tutorial ends if the browser ends it: Home for the tour, the origin for a guide.
    const endScreen: RealScreen =
      o?.owner === 'guide' && screen.kind === 'practice'
        ? guideEnd(screen, 'origin').end
        : { kind: 'home' };
    const decision = decidePop({
      entry: readEntry(event.state),
      path: window.location.pathname,
      cur: cur.current,
      top: top.current,
      expecting: expecting.current?.idx ?? null,
      leaveOpen: pendingLeave !== null,
      unsaved: unsavedRef.current !== null && !bypass.current,
      dialogOpen: document.querySelector('dialog[open]') !== null,
      owned: o ? { idx: o.idx, endPath: screenToPath(endScreen) } : null,
      shown: real,
      loaded: sync.loaded,
      statusOf: (id) => sessions.find((s) => s.id === id)?.status,
    });
    // A traversal the user overtook is no longer waited for.
    const waited = expecting.current;
    if (decision.type !== 'arrived') expecting.current = null;
    switch (decision.type) {
      case 'arrived':
        expecting.current = null;
        if (waited) {
          cur.current = waited.idx;
          if (waited.then) writeEntry(waited.then, waited.idx, 'replace');
        }
        break;
      case 'none':
        break;
      case 'undo':
        expecting.current = { idx: cur.current, then: null };
        window.history.go(decision.delta);
        break;
      case 'ask':
        expecting.current = { idx: cur.current, then: null };
        window.history.go(decision.delta);
        setPendingLeave({ kind: 'history', delta: decision.target });
        break;
      case 'endTutorial': {
        owned.current = null;
        if (o?.owner === 'guide') endGuide('origin');
        else endTour(false);
        if (decision.accept) {
          cur.current = decision.landed;
          top.current = Math.max(top.current, decision.landed);
          window.scrollTo(0, 0);
        } else if (o) {
          // Back to the tutorial's own entry, which becomes the end screen once it is there.
          expecting.current = { idx: o.idx, then: endScreen };
          window.history.go(o.idx - decision.landed);
        }
        break;
      }
      case 'skip':
        // `cur` stays on the entry whose screen is on view while skipping, so a skip that ends in
        // an undo or a prompt measures its way back from the right entry.
        top.current = Math.max(top.current, decision.landed);
        window.history.go(decision.step);
        break;
      case 'show':
        cur.current = decision.landed;
        top.current = Math.max(top.current, decision.landed);
        screenRef.current = decision.screen;
        setScreen(decision.screen);
        setPlusMenu(null);
        window.scrollTo(0, 0);
        bypass.current = false;
        if (!sync.loaded && screenId(decision.screen) !== null) setSettling(true);
        if (decision.write) writeEntry(decision.screen, decision.landed, 'replace');
        break;
    }
  };
  useEffect(() => {
    const listener = (event: PopStateEvent) => onPop.current(event);
    window.addEventListener('popstate', listener);
    return () => window.removeEventListener('popstate', listener);
  }, []);

  // Once the sessions are here, a screen that names one is corrected for what it is now. Set while
  // rendering, so the render that follows already has the fixed screen and a finished session's tab
  // is never drawn as editable (BR-BH10).
  if (settling && sync.loaded) {
    setSettling(false);
    if (screen.kind !== 'practice') {
      const fixed = fixScreen(screen, (id) => sessions.find((s) => s.id === id)?.status, 'load');
      if (fixed !== screen) {
        setScreen(fixed);
        fixPending.current = true;
      }
    }
  }
  useEffect(() => {
    if (!fixPending.current) return;
    fixPending.current = false;
    writeEntry(realOf(screen), cur.current, 'replace');
  }, [screen]);

  // Whether a load has ever landed. Set while rendering rather than in an
  // effect, so the render that follows the first load already knows.
  const [hasLoaded, setHasLoaded] = useState(false);
  if (!hasLoaded && sync.status !== 'loading') setHasLoaded(true);

  // The invite's flow is drawn over "Loading your sessions…" too, so "Checking…" shows as soon as
  // the app is up (BR-G1). It's one keyed element in `<main>` in both returns, so React keeps the
  // same flow when the load lands, and the link isn't checked twice. A failed first load puts the
  // flow aside until a load succeeds, because the modal would cover the banner's "Try again".
  const joinFlow =
    join?.started && !(sync.status === 'error' && !sync.loaded) ? (
      <JoinFlow
        key="join-flow"
        raw={join.raw}
        ready={joinFlowReady({ loaded: sync.loaded, profileStatus: profile.status })}
        member={join.member}
        onClose={closeJoin}
      />
    ) : null;

  // Nothing can be shown until the first load lands; an empty app would read
  // as lost data rather than as data still on its way. A later reload on
  // Collection, from "Try again" after a failed payment, keeps the page up, so
  // its open cards and the amount typed into a refused form survive and can be
  // saved again once the server's copy shows the payment wasn't recorded.
  // The practice stays up for the same reason: a reload of the real store behind it mustn't
  // replace the guide with a spinner.
  if (
    sync.status === 'loading' &&
    !(hasLoaded && (screen.kind === 'collection' || screen.kind === 'practice'))
  ) {
    return (
      <PageShell header={<Header />}>
        <div className={styles.loading} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          Loading your sessions…
        </div>
        {joinFlow}
      </PageShell>
    );
  }

  // The tour only needs the shape of the screen, not which session is open.
  // The tour never runs during a guide, because starting one ends it first.
  const shown = screen.kind === 'practice' ? screen.back : screen;
  const tourScreen: ScreenShape =
    shown.kind === 'session'
      ? { kind: 'session', tab: shown.tab }
      : { kind: shown.kind === 'historyDetail' ? 'history' : shown.kind };

  // After a failed first load neither a session nor "Session not found" can be told apart, so the
  // banner shows and the address stays until a load succeeds (BR-BH13, AC-BH6.5).
  // Only for a screen the address named: one made in the app, such as a session created while the
  // first load has failed, has nothing to wait for.
  const waiting =
    settling && !sync.loaded && (screen.kind === 'session' || screen.kind === 'historyDetail');

  return (
    <PageShell
      header={
        <Header
          onOpenProfile={() => setProfileOpen(true)}
          onOpenFriends={() => setFriendsOpen(true)}
          onOpenTutorials={() => setTutorialsOpen(true)}
          bell={
            <NotificationBell
              inert={phase === 'running' || screen.kind === 'practice'}
              onOpen={openFromNotification}
            />
          }
        />
      }
      nav={nav}
    >
      <OnboardingDialog
        open={phase === 'intro'}
        title="Welcome to Hati!"
        message="Hati splits a group's spending and works out who owes whom. Here's a quick tutorial through it — it takes about a minute."
        onDismiss={() => {
          markSeen();
          setPhase('off');
        }}
      >
        <Button
          variant="ghost"
          onClick={() => {
            markSeen();
            setPhase('off');
          }}
        >
          Skip tutorial
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            // The tour's first step is on Home, and the welcome can open on Collection after a
            // join (BR-G2), so the tour starts from Home.
            window.scrollTo(0, 0);
            startTutorialEntry('tour', { kind: 'home' });
            setScreen({ kind: 'home' });
            setPhase('running');
          }}
        >
          Take the tour
        </Button>
      </OnboardingDialog>
      <OnboardingTour
        // Prefixed because the tour and the practice are siblings, so two counters at the same
        // number would otherwise give them the same key.
        key={`tour-${tourKey}`}
        run={phase === 'running'}
        screen={tourScreen}
        onNavigate={tourNavigate}
        onDone={(completed) => {
          endTour(completed);
          releaseTutorial({ kind: 'home' });
        }}
      />
      <OnboardingDialog
        open={phase === 'done'}
        title="You're all set!"
        message="Next, see how to log an expense with a practice group. Nothing you do there is saved."
        onDismiss={laterAfterTour}
      >
        <Button variant="ghost" onClick={laterAfterTour}>
          Maybe later
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            setPhase('off');
            // The tour's own end has already put the app on Home and scheduled its draft for
            // cleanup, so Home is where the guide starts and where it ends.
            launch('expenses', 'menu', !finishedPreview.current);
          }}
        >
          Show me
        </Button>
      </OnboardingDialog>
      <WhatsNewDialog
        open={whatsNewOpen}
        // The preview shows exactly what an account that last saw the chosen version would see.
        notes={whatsNewNotes(whatsNewPreview ?? whatsNewSeen)}
        onClose={closeWhatsNew}
        onShowMeHow={() => {
          // A previewed What's new writes nothing, so neither does the guide it starts.
          const mark = whatsNewPreview === null;
          closeWhatsNew();
          startTutorial('expenses', 'menu', mark);
        }}
      />
      {offer && (
        <GuideOfferDialog
          guide={offer.guide}
          onAnswer={(show) => {
            const { guide, preview } = offer;
            setOffer(null);
            // The origin is the screen the offer opened on (BR-TG20).
            if (show) startTutorial(guide, 'menu', !preview);
            else if (!preview) markGuideSeen(guide);
          }}
        />
      )}
      {joinFlow}
      {addMe?.started && <AddMeFlow key="add-me-flow" raw={addMe.raw} onClose={closeAddMe} />}
      {joinPaste !== null && (
        <JoinSessionDialog
          onCancel={() => {
            focusAfterJoin.current = joinPaste.returnTo;
            setJoinPaste(null);
          }}
          onInvite={(token) => {
            // Straight to a started flow: the user is signed in and everything has loaded, so
            // there is no stash and no address change.
            setJoin({ raw: token, started: true, stashed: false, returnTo: joinPaste.returnTo });
            setJoinPaste(null);
          }}
        />
      )}
      {naming && (
        <NewSessionDialog
          onCancel={() => setNaming(false)}
          onCreate={(raw) => {
            setNaming(false);
            startSession(raw);
          }}
        />
      )}
      {profileOpen && <ProfileDialog onClose={() => setProfileOpen(false)} />}
      {friendsOpen && (
        <FriendsDialog
          canAdd={phase === 'off' && screen.kind !== 'practice'}
          onInvite={(token) => {
            // Friends closes and the ordinary join flow opens on the link, as New Collection's
            // does (AC-F4.53). There is no stash, and nothing about friends is said.
            setFriendsOpen(false);
            setJoin({ raw: token, started: true, stashed: false });
          }}
          initialAdding={friendsEntry}
          onClose={() => {
            setFriendsOpen(false);
            setFriendsEntry(null);
          }}
          onOpenProfile={(entry) => {
            setFriendsOpen(false);
            setFriendsEntry(null);
            setAfterName({ kind: 'friends', adding: entry });
            setProfileOpen(true);
          }}
        />
      )}
      {tutorialsOpen && (
        <TutorialsDialog
          onChoose={(tutorial) => {
            setTutorialsOpen(false);
            startTutorial(tutorial, 'menu');
          }}
          onClose={() => setTutorialsOpen(false)}
        />
      )}
      <ConfirmDialog
        open={pendingLeave !== null}
        title="Leave without saving?"
        message={unsavedNote ?? ''}
        confirmLabel="Discard and leave"
        cancelLabel="Stay"
        destructive
        // For a Back or Forward the address was already put back, so staying leaves the work as it
        // was (AC-BH9.2).
        onCancel={() => setPendingLeave(null)}
        onConfirm={() => {
          const pending = pendingLeave;
          setPendingLeave(null);
          if (pending === null) return;
          if (pending.kind === 'tutorial') {
            // Launching replaces the workspace, which drops the staged items or ends the
            // saved-item edit with the saved item unchanged, as leaving does today.
            launch(pending.tutorial, pending.via, pending.mark);
          } else if (pending.kind === 'screen') {
            goTo(pending.to);
          } else {
            // The move goes ahead as a traversal, so the Forward stack is kept. Showing the new
            // screen unmounts Expenses, which drops the work as leaving does today (AC-BH9.3).
            bypass.current = true;
            window.history.go(pending.delta);
          }
        }}
      />
      {/* Failures stay in the store, so they show as soon as the guide ends (BR-TG25). */}
      {screen.kind !== 'practice' && (
        <SyncBanner
          sticky={screen.kind === 'collection'}
          showProfileError={screen.kind === 'collection'}
        />
      )}
      {screen.kind === 'home' && (
        <HomePage
          onOpenSession={openFromHome}
          onNewSession={newSession}
          showDevTools={phase !== 'running'}
          onPreviewTour={import.meta.env.DEV ? previewTour : undefined}
          onPreviewWhatsNew={import.meta.env.DEV ? (seen) => setWhatsNewPreview(seen) : undefined}
          onPreviewOffer={
            import.meta.env.DEV ? (guide) => setOffer({ guide, preview: true }) : undefined
          }
          onAskAlreadySettled={
            import.meta.env.DEV
              ? () => navigate({ kind: 'collection', previewSettled: true }, 'push')
              : undefined
          }
        />
      )}
      {screen.kind === 'collection' && (
        <CollectionPage
          // Not the open card: opening and closing cards must keep the page mounted, so a refused
          // payment form and the page's own state survive (AC-BH4.4).
          key={`collection-${collectionMount}`}
          openSessionId={screen.openSessionId}
          onOpenChange={(id, how) => {
            const shown = screenRef.current;
            if (shown.kind !== 'collection') return;
            navigate(
              { ...shown, openSessionId: id ?? undefined, arrival: undefined },
              how === 'tap' ? 'push' : 'replace',
            );
          }}
          // Never over the tour, What's new or another dialog (BR-W10, E-S11).
          canAsk={
            phase === 'off' &&
            !whatsNewOpen &&
            !profileOpen &&
            !friendsOpen &&
            !tutorialsOpen &&
            !naming &&
            offer === null &&
            !joinActive
          }
          previewSettled={screen.previewSettled}
          onHelp={phase === 'running' ? undefined : () => startTutorial('collection', 'help')}
          onJoin={joinAvailable ? () => openJoin(COLLECTION_JOIN_ID) : undefined}
          onOfferClear={setCollectionClear}
          autoOpen={phase !== 'running' && !screen.restored}
          arrival={screen.arrival}
          onViewDetails={(sessionId) =>
            navigate({ kind: 'historyDetail', sessionId, back: 'collection' }, 'push')
          }
          onOpenInHistory={(sessionId) =>
            navigate({ kind: 'historyDetail', sessionId, back: 'history' }, 'push')
          }
          // An arrival on a card that is already in History goes to its detail page, with a notice
          // unless the reader asked to open it (AC-H9.1 to AC-H9.5).
          onArriveSettled={(sessionId) =>
            navigate(
              {
                kind: 'historyDetail',
                sessionId,
                back: 'history',
                notice: screen.arrival === 'open' ? undefined : 'nothingToDo',
              },
              'replace',
            )
          }
          inviteUrlFor={inviteUrlFor}
        />
      )}
      {screen.kind === 'history' && (
        <HistoryPage
          onOpenSession={(sessionId) =>
            navigate({ kind: 'historyDetail', sessionId, back: 'history' }, 'push')
          }
        />
      )}
      {screen.kind === 'historyDetail' && !waiting && (
        <HistoryDetailPage
          sessionId={screen.sessionId}
          back={screen.back}
          notice={screen.notice}
          // Back to a card keeps it open, and sets no arrival, so it can't bounce (AC-H4.3).
          onBack={() =>
            navigate(
              screen.back === 'collection'
                ? { kind: 'collection', openSessionId: screen.sessionId }
                : { kind: 'history' },
              'push',
            )
          }
          onOpenInCollection={(sessionId) =>
            navigate({ kind: 'collection', openSessionId: sessionId }, 'push')
          }
          onDeleted={() =>
            navigate(
              screen.back === 'collection' ? { kind: 'collection' } : { kind: 'history' },
              'push',
            )
          }
          inviteUrlFor={inviteUrlFor}
          onLeft={(title) => {
            navigate({ kind: 'history' }, 'push');
            setAnnouncement(`Stopped tracking ${title}.`);
          }}
        />
      )}
      {screen.kind === 'session' && !waiting && (
        <SessionWorkspace
          sessionId={screen.sessionId}
          paidByPicks={paidByPicks}
          tab={screen.tab}
          onTabChange={(tab) => navigate({ ...screen, tab }, 'push')}
          onBack={() => {
            // The session just used is now first on Home, so land where it is (AC-9.4).
            window.scrollTo(0, 0);
            navigate({ kind: 'home' }, 'push');
          }}
          // Landing on Collection, with the session open, is the confirmation
          // that the numbers are final and collecting has started.
          onClosed={(closeSaved, dueDate, payTo) => {
            // Before the move, so Collection finds the job already preparing.
            const finished = sessions.find((s) => s.id === screen.sessionId);
            if (finished) startFinishSoa(finished, closeSaved, dueDate, payTo);
            window.scrollTo(0, 0);
            navigate(
              { kind: 'collection', openSessionId: screen.sessionId, arrival: 'finish' },
              'replace',
            );
          }}
          onHelp={phase === 'running' ? undefined : () => startTutorial('expenses', 'help')}
          onUnsavedChange={reportUnsaved}
          showDevTools={phase !== 'running'}
          keepTabsExpanded={phase === 'running'}
        />
      )}
      {screen.kind === 'practice' &&
        (screen.guide === 'expenses' ? (
          <PracticeExpenses key={`guide-${guideKey}`} onEnd={endGuideAndRelease} />
        ) : (
          <PracticeCollection key={`guide-${guideKey}`} onEnd={endGuideAndRelease} />
        ))}
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
    </PageShell>
  );
}
