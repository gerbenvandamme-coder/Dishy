"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { neoWell } from "@/components/dishes/neo";
import { normalizeName, sameName } from "@/components/dishes/dishHelpers";
import type { CatalogEntry } from "@/components/dishes/useIngredientCatalog";

const MAX_SUGGESTIONS = 8;

interface IngredientPickerProps {
  /** Accessible name, for example "Eiwit toevoegen". */
  label: string;
  /** The ingredient list for this group. */
  options: readonly CatalogEntry[];
  /** Names the dish already has in this group. They are not suggested again. */
  taken: readonly string[];
  /** One-off dishes may also get an ingredient that is not in the list. Library dishes may not. */
  allowFree: boolean;
  onAdd: (name: string) => void;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Type-ahead for the ingredients of a dish. While the field has focus it offers the ingredients that
 * are not on the dish yet, narrowed down as you type. Suggestions are big tap targets and the field stays
 * focused, so several ingredients can be added in a row on a phone.
 */
export function IngredientPicker({ label, options, taken, allowFree, onAdd }: IngredientPickerProps) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);

  const clean = normalizeName(query);
  const lower = clean.toLowerCase();
  const available = options.filter((option) => !taken.some((name) => sameName(name, option.name)));
  const suggestions = (
    lower
      ? [
          ...available.filter((option) => option.name.toLowerCase().startsWith(lower)),
          ...available.filter(
            (option) =>
              !option.name.toLowerCase().startsWith(lower) && option.name.toLowerCase().includes(lower),
          ),
        ]
      : available
  ).slice(0, MAX_SUGGESTIONS);

  const exact = options.find((option) => sameName(option.name, clean));
  const alreadyOnDish = clean.length > 0 && taken.some((name) => sameName(name, clean));
  const canAddFree = allowFree && clean.length > 0 && !exact && !alreadyOnDish;
  const showEmptyHint = !allowFree && clean.length > 0 && suggestions.length === 0 && !alreadyOnDish;

  const commit = (name: string) => {
    onAdd(name);
    setQuery("");
  };

  const handleSubmit = () => {
    if (exact && !alreadyOnDish) commit(exact.name);
    else if (canAddFree) commit(capitalize(clean));
    else if (suggestions.length === 1) commit(suggestions[0].name);
  };

  const chip =
    "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-2xl bg-(--tactile-bg) px-3.5 py-2 text-sm font-medium text-foreground tactile-btn focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

  return (
    <div className="flex flex-col gap-2">
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            handleSubmit();
          }
        }}
        placeholder={allowFree ? "Zoek of typ een ingrediënt" : "Zoek een ingrediënt"}
        aria-label={label}
        maxLength={60}
        autoComplete="off"
        autoCorrect="off"
        enterKeyHint="done"
        className={neoWell}
      />

      {(focused || clean.length > 0) && (
        // Keeps the field focused while a suggestion is tapped, so the keyboard stays up.
        <div
          className="flex flex-wrap gap-2"
          onPointerDown={(event) => event.preventDefault()}
          role="group"
          aria-label={`Suggesties voor ${label}`}
        >
          {suggestions.map((option) => (
            <button key={option.name} type="button" onClick={() => commit(option.name)} className={chip}>
              <Plus className="size-4 text-sage-ink" aria-hidden />
              {option.name}
            </button>
          ))}
          {canAddFree && (
            <button
              type="button"
              onClick={() => commit(capitalize(clean))}
              className={cn(chip, "text-sage-ink")}
            >
              <Plus className="size-4" aria-hidden />
              Eigen ingrediënt: {capitalize(clean)}
            </button>
          )}
          {alreadyOnDish && (
            <p className="text-xs text-muted-foreground">{capitalize(clean)} staat al bij dit gerecht.</p>
          )}
          {showEmptyHint && (
            <p className="text-xs text-muted-foreground">
              Staat niet in je ingrediëntenlijst.{" "}
              <Link href="/configurator" className="font-semibold text-sage-ink underline underline-offset-2">
                Voeg het toe in de configurator
              </Link>
              .
            </p>
          )}
          {suggestions.length === 0 && !canAddFree && !showEmptyHint && !alreadyOnDish && (
            <p className="text-xs text-muted-foreground">Alles uit de lijst staat al bij dit gerecht.</p>
          )}
        </div>
      )}
    </div>
  );
}
