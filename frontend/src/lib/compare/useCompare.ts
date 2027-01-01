import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "shopsphere.compare_ids";
const CHANGE_EVENT = "shopsphere:compare-change";
export const MAX_COMPARE_ITEMS = 4;

function readIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeIds(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function useCompare() {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    setIds(readIds());
    const sync = () => setIds(readIds());
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const has = useCallback((id: string) => ids.includes(id), [ids]);

  const add = useCallback((id: string): { added: boolean; reason?: string } => {
    const current = readIds();
    if (current.includes(id)) return { added: true };
    if (current.length >= MAX_COMPARE_ITEMS) {
      return {
        added: false,
        reason: `You can compare up to ${MAX_COMPARE_ITEMS} products at once.`,
      };
    }
    writeIds([...current, id]);
    return { added: true };
  }, []);

  const remove = useCallback((id: string) => {
    const current = readIds();
    writeIds(current.filter((x) => x !== id));
  }, []);

  const toggle = useCallback((id: string): { active: boolean; reason?: string } => {
    const current = readIds();
    if (current.includes(id)) {
      writeIds(current.filter((x) => x !== id));
      return { active: false };
    }
    if (current.length >= MAX_COMPARE_ITEMS) {
      return {
        active: false,
        reason: `You can compare up to ${MAX_COMPARE_ITEMS} products at once.`,
      };
    }
    writeIds([...current, id]);
    return { active: true };
  }, []);

  const setAt = useCallback((index: number, id: string): { updated: boolean; reason?: string } => {
    const current = readIds();
    const existingIdx = current.indexOf(id);
    if (existingIdx !== -1 && existingIdx !== index) {
      return { updated: false, reason: "This product is already in your comparison." };
    }
    const next = [...current];
    if (index < next.length) {
      next[index] = id;
    } else if (next.length < MAX_COMPARE_ITEMS) {
      next.push(id);
    } else {
      return {
        updated: false,
        reason: `You can compare up to ${MAX_COMPARE_ITEMS} products at once.`,
      };
    }
    writeIds(next);
    return { updated: true };
  }, []);

  const clear = useCallback(() => {
    writeIds([]);
  }, []);

  return {
    ids,
    count: ids.length,
    maxItems: MAX_COMPARE_ITEMS,
    has,
    add,
    setAt,
    remove,
    toggle,
    clear,
  };
}
