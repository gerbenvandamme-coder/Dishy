"use client";

import { useEffect, useMemo, useState } from "react";
import type { IngredientGroup } from "@/types/dish";
import type { CustomIngredient } from "@/types/customIngredient";
import { getBuilderOverrides, getCustomIngredients, type BuilderOverride } from "@/lib/supabase";
import { BUILDER_PILLARS } from "@/components/configurator/builderCatalog";
import { normalizeName, sameName } from "@/components/dishes/dishHelpers";

/** One ingredient of the shared ingredient list. */
export interface CatalogEntry {
  name: string;
  group: IngredientGroup;
}

/**
 * The shared ingredient list: the built-in ingredients of the configurator (minus the ones hidden
 * in edit mode) plus everything users added themselves. A dish picks its ingredients from this list.
 * Nothing is fetched while `enabled` is false, so a closed or read-only dish costs no requests.
 */
export function useIngredientCatalog(enabled: boolean): CatalogEntry[] {
  const [custom, setCustom] = useState<readonly CustomIngredient[]>([]);
  const [overrides, setOverrides] = useState<readonly BuilderOverride[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    Promise.all([getCustomIngredients(), getBuilderOverrides()])
      .then(([customItems, overrideItems]) => {
        if (cancelled) return;
        setCustom(customItems);
        setOverrides(overrideItems);
      })
      .catch((error: unknown) => {
        console.warn("[ingredient-catalog] Could not load the ingredient list.", error);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return useMemo(() => {
    const hiddenIds = new Set(
      overrides.filter((item) => item.kind === "hidden_option").map((item) => item.id),
    );
    const entries: CatalogEntry[] = [];
    const add = (name: string, group: IngredientGroup) => {
      if (!entries.some((entry) => entry.group === group && sameName(entry.name, name))) {
        entries.push({ name, group });
      }
    };
    for (const pillar of BUILDER_PILLARS) {
      for (const section of pillar.sections) {
        for (const option of section.options) {
          const id = `hide:${pillar.id}:${section.label}:${normalizeName(option).toLowerCase()}`;
          if (!hiddenIds.has(id)) add(option, section.group);
        }
      }
    }
    for (const item of custom) add(item.name, item.group);
    return entries;
  }, [custom, overrides]);
}
