"use client";

import { useCallback, useEffect, useState } from "react";
import {
  deleteBuilderOverrides,
  getBuilderOverrides,
  saveBuilderOverride,
  subscribeToBuilderOverrides,
  type BuilderOverride,
} from "@/lib/supabase";
import { normalizeName } from "@/components/dishes/dishHelpers";

const hiddenId = (pillarId: string, section: string, name: string) =>
  `hide:${pillarId}:${section}:${normalizeName(name).toLowerCase()}`;
const labelId = (pillarId: string, section: string) => `label:${pillarId}:${section}`;

/**
 * Edits to the built-in catalog: hidden ingredients and renamed subtitles.
 * Loads on mount and reloads when another session changes the table.
 */
export function useBuilderOverrides() {
  const [items, setItems] = useState<BuilderOverride[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      getBuilderOverrides()
        .then((loaded) => {
          if (!cancelled) setItems(loaded);
        })
        .catch((error: unknown) => {
          console.warn("[builder-overrides] Could not load overrides.", error);
        });
    };
    load();
    const unsubscribe = subscribeToBuilderOverrides(load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const isHidden = useCallback(
    (pillarId: string, section: string, name: string) => {
      const id = hiddenId(pillarId, section, name);
      return items.some((item) => item.id === id);
    },
    [items],
  );

  const hiddenCount = useCallback(
    (pillarId: string) =>
      items.filter((item) => item.kind === "hidden_option" && item.pillarId === pillarId).length,
    [items],
  );

  /** The label to show for a built-in subtitle: the renamed one, or the original. */
  const labelFor = useCallback(
    (pillarId: string, section: string) =>
      items.find((item) => item.id === labelId(pillarId, section))?.value ?? section,
    [items],
  );

  const hide = useCallback((pillarId: string, section: string, name: string) => {
    const item: BuilderOverride = {
      id: hiddenId(pillarId, section, name),
      kind: "hidden_option",
      pillarId,
      key: `${section}:${name}`,
      value: null,
    };
    setItems((previous) =>
      previous.some((existing) => existing.id === item.id) ? previous : [...previous, item],
    );
    saveBuilderOverride(item).catch((error: unknown) => {
      console.warn("[builder-overrides] Could not save override.", error);
    });
  }, []);

  const restoreHidden = useCallback(
    (pillarId: string) => {
      const ids = items
        .filter((item) => item.kind === "hidden_option" && item.pillarId === pillarId)
        .map((item) => item.id);
      setItems((previous) => previous.filter((item) => !ids.includes(item.id)));
      deleteBuilderOverrides(ids).catch((error: unknown) => {
        console.warn("[builder-overrides] Could not delete overrides.", error);
      });
    },
    [items],
  );

  /** Renames a built-in subtitle. An empty or unchanged name clears the rename. */
  const renameSection = useCallback((pillarId: string, original: string, next: string) => {
    const id = labelId(pillarId, original);
    const clean = normalizeName(next);
    if (!clean || clean === original) {
      setItems((previous) => previous.filter((item) => item.id !== id));
      deleteBuilderOverrides([id]).catch((error: unknown) => {
        console.warn("[builder-overrides] Could not delete override.", error);
      });
      return;
    }
    const item: BuilderOverride = { id, kind: "section_label", pillarId, key: original, value: clean };
    setItems((previous) => [...previous.filter((existing) => existing.id !== id), item]);
    saveBuilderOverride(item).catch((error: unknown) => {
      console.warn("[builder-overrides] Could not save override.", error);
    });
  }, []);

  return { isHidden, hiddenCount, labelFor, hide, restoreHidden, renameSection };
}

export type BuilderOverrides = ReturnType<typeof useBuilderOverrides>;
