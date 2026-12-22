import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { RoleDTO } from '@poi/shared';
import { api, currentActor, setCurrentActor, subscribeActor } from './api';

export interface ActorState {
  actor: string;
  setActor: (a: string) => void;
  roles: RoleDTO[];
  rolesLoaded: boolean;
  info: (role: string) => RoleDTO | undefined;
  isAuditor: boolean;
  isDonor: boolean;
  isNgo: boolean;
}

export function useActorState(): ActorState {
  const actor = useSyncExternalStore(subscribeActor, currentActor, () => 'ngo');
  const [roles, setRoles] = useState<RoleDTO[]>([]);
  const [rolesLoaded, setRolesLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .roles()
      .then((r) => {
        if (!alive) return;
        setRoles(r);
        setRolesLoaded(true);
        // If the stored actor is no longer in the keyring (redeploy), reset to ngo.
        if (r.length && !r.some((x) => x.role === currentActor())) setCurrentActor('ngo');
      })
      .catch(() => alive && setRolesLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  const info = useCallback((role: string) => roles.find((r) => r.role === role), [roles]);
  const setActor = useCallback((a: string) => setCurrentActor(a), []);
  return {
    actor,
    setActor,
    roles,
    rolesLoaded,
    info,
    isAuditor: actor.startsWith('auditor'),
    isDonor: actor === 'donor' || actor === 'donor2',
    isNgo: actor === 'ngo',
  };
}

/** Simple fetch hook with reload + polling. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = [], opts: { pollMs?: number } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    const run = async (showSpinner: boolean) => {
      if (showSpinner) setLoading(true);
      try {
        const res = await fnRef.current();
        if (!alive) return;
        setData(res);
        setError(null);
      } catch (err) {
        if (!alive) return;
        setError((err as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    };
    void run(true);
    if (opts.pollMs) {
      timer = setInterval(() => void run(false), opts.pollMs);
    }
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, opts.pollMs]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}
