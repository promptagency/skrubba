// Hands the one session to React (see createSession.ts).
import { createContext, type ReactNode, useContext, useState, useSyncExternalStore } from "react";
import { createBrowserMasker } from "../engine/index.ts";
import { createSession, type Session, type SessionView } from "./createSession.ts";

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session] = useState(() => createSession(createBrowserMasker()));
  return <SessionContext value={session}>{children}</SessionContext>;
}

export function useSession(): { session: Session; state: SessionView } {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession outside SessionProvider");
  return { session, state: useSyncExternalStore(session.subscribe, session.getState) };
}
