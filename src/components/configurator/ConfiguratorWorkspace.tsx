"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Dish, IngredientGroup, WeeklyMealPlan } from "@/types/dish";
import { getMealPlan, saveMealPlan } from "@/lib/supabase";
import { useApp } from "@/components/app/AppProvider";
import { setPendingAssignment } from "@/lib/pendingAssignment";
import { dayNameOf, formatShortDate, fromDateKey, toDateKey } from "@/components/calendar/weekUtils";
import {
  EMPTY_DRAFT,
  addItem,
  countItems,
  suggestDishName,
  toggleItem,
  type Draft,
} from "@/components/configurator/draft";
import { TemplateWizard } from "@/components/configurator/TemplateWizard";
import { CustomDishBuilder } from "@/components/configurator/CustomDishBuilder";
import { SaveDishPanel } from "@/components/configurator/SaveDishPanel";
import { useCustomIngredients } from "@/components/configurator/useCustomIngredients";
import { useBuilderOverrides } from "@/components/configurator/useBuilderOverrides";

/** Where the user lands after saving a dish. */
const AFTER_SAVE_PATH = "/gerechten";

/* The URL only exists in the browser. The server snapshot is empty, so the
   static HTML never contains them and hydration cannot mismatch. */
const subscribeNoop = () => () => {};
const getSearch = (): string => window.location.search;
const getServerValue = (): string => "";

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date such as "2026-11-18". */
function isValidDateKey(key: string): boolean {
  return DATE_KEY_PATTERN.test(key) && toDateKey(fromDateKey(key)) === key;
}

function describeDay(key: string): string {
  return isValidDateKey(key) ? `${dayNameOf(key)} ${formatShortDate(key)}` : "";
}

/**
 * Owns the dish being composed. The template wizard and the free-form builder both
 * write to the same draft, and the save panel turns it into a library dish.
 */
export function ConfiguratorWorkspace() {
  const router = useRouter();
  const { dishes, upsertDish } = useApp();
  const customIngredients = useCustomIngredients();
  const builderOverrides = useBuilderOverrides();
  const pathname = usePathname();

  // "?dag=YYYY-MM-DD" is set by the weekplanner when the user wants a one-off dish for that day.
  const search = useSyncExternalStore(subscribeNoop, getSearch, getServerValue);
  const dayParam = new URLSearchParams(search).get("dag") ?? "";
  const fromPlanner = isValidDateKey(dayParam);
  // Without a day from the planner, the user picks the day in the planner's assign mode.
  const weekDate = fromPlanner ? dayParam : "";
  const [plan, setPlan] = useState<WeeklyMealPlan[]>([]);
  const [addingToWeek, setAddingToWeek] = useState(false);

  // The "Zet op weekmenu" button must never stay in its loading state. When the user comes back
  // to this page (client navigation keeps it alive, or the browser restores it), the work is over.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset on (re)entering the page
    setAddingToWeek(false);
  }, [pathname]);
  useEffect(() => {
    const reset = () => setAddingToWeek(false);
    window.addEventListener("pageshow", reset);
    return () => {
      window.removeEventListener("pageshow", reset);
    };
  }, []);

  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [customName, setCustomName] = useState<string | null>(null);
  const [prepTime, setPrepTime] = useState("");
  const [scrollToken, setScrollToken] = useState(0);
  const saveSectionRef = useRef<HTMLElement | null>(null);

  const autoName = suggestDishName(draft);
  const name = customName ?? autoName;

  // After a template is applied, bring the finished dish into view.
  useEffect(() => {
    if (scrollToken === 0) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const section = saveSectionRef.current;
    if (!section) return;
    section.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    section.focus({ preventScroll: true });
  }, [scrollToken]);

  const handleApplyTemplate = (next: Draft) => {
    setDraft(next);
    setCustomName(null);
    setScrollToken((previous) => previous + 1);
  };

  const handleToggle = (group: IngredientGroup, item: string) =>
    setDraft((previous) => toggleItem(previous, group, item));

  const handleAdd = (group: IngredientGroup, item: string) =>
    setDraft((previous) => addItem(previous, group, item));

  const handleClear = () => {
    setDraft(EMPTY_DRAFT);
    setCustomName(null);
  };

  const handleSave = (dish: Dish) => {
    upsertDish(dish);
    router.push(AFTER_SAVE_PATH);
  };

  // The plan is only read to warn about a day that already has a dish.
  useEffect(() => {
    let cancelled = false;
    getMealPlan()
      .then((loaded) => {
        if (!cancelled) setPlan(loaded);
      })
      .catch((error: unknown) => {
        console.warn("[configurator] Could not load the meal plan.", error);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const plannedEntry = plan.find((entry) => entry.date === weekDate);
  const replacesDishName =
    plannedEntry?.oneOffDish?.name ??
    (plannedEntry?.dishId ? dishes?.find((dish) => dish.id === plannedEntry.dishId)?.name : undefined);

  /**
   * Puts the dish on the weekmenu as a one-off dish. It is stored in the plan, not in the library.
   * With a day from the planner it is placed right away. Without one, the dish waits and the
   * planner opens in assign mode, where the user taps the day.
   */
  const handleAddToWeek = (dish: Dish) => {
    if (!isValidDateKey(weekDate)) {
      setAddingToWeek(true);
      setPendingAssignment(dish);
      router.push("/?toewijzen=1");
      return;
    }
    const date = weekDate;
    setAddingToWeek(true);
    getMealPlan()
      .catch((error: unknown) => {
        console.warn("[configurator] Could not load the meal plan.", error);
        return [] as WeeklyMealPlan[];
      })
      .then((latest) => {
        const entry: WeeklyMealPlan = {
          date,
          dayOfWeek: dayNameOf(date),
          oneOffDish: dish,
          activeVariations: [],
        };
        const next = latest.some((existing) => existing.date === date)
          ? latest.map((existing) => (existing.date === date ? entry : existing))
          : [...latest, entry];
        return saveMealPlan(next, [entry]);
      })
      .then(() => router.push(`/?week=${date}`))
      .catch((error: unknown) => {
        console.warn("[configurator] Could not add the dish to the week.", error);
        setAddingToWeek(false);
      });
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 pt-8 pb-32 sm:px-6 sm:pt-12">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl leading-tight font-black tracking-tight sm:text-4xl">
          Stel een gerecht samen
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Start met een template of kies zelf je ingrediënten. Bewaar het resultaat in je
          bibliotheek, of zet het eenmalig op het weekmenu.
        </p>
        {fromPlanner && (
          <p
            role="status"
            className="rounded-2xl border border-sage-border bg-sage-tint px-4 py-3 text-sm font-medium text-foreground"
          >
            Je stelt een eenmalig gerecht samen voor <strong>{describeDay(dayParam)}</strong>. Het
            komt niet in je bibliotheek, tenzij je dat zelf kiest.
          </p>
        )}
      </header>

      <TemplateWizard hasExistingDraft={countItems(draft) > 0} onApply={handleApplyTemplate} />

      <CustomDishBuilder
        draft={draft}
        customItems={customIngredients.items}
        onToggle={handleToggle}
        onAdd={handleAdd}
        onAddCustom={customIngredients.add}
        onRemoveCustom={customIngredients.remove}
        onRenameCustomSection={customIngredients.renameSection}
        overrides={builderOverrides}
      />

      <SaveDishPanel
        sectionRef={saveSectionRef}
        draft={draft}
        name={name}
        nameIsCustom={customName !== null}
        prepTime={prepTime}
        ready={dishes !== null}
        weekDateLabel={describeDay(weekDate)}
        replacesDishName={replacesDishName}
        fromPlanner={fromPlanner}
        addingToWeek={addingToWeek}
        onNameChange={setCustomName}
        onResetName={() => setCustomName(null)}
        onPrepTimeChange={setPrepTime}
        onClear={handleClear}
        onSave={handleSave}
        onAddToWeek={handleAddToWeek}
      />
    </div>
  );
}