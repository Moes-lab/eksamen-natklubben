import "server-only";
import { EVENT_TYPE_LABELS, SPECIAL_CONDITION_LABELS, formatCount, formatDate } from "@/lib/format";
import { GUEST_CATEGORIES } from "@/lib/guest-categories";
import { formatOre } from "@/lib/money";
import { SOURCE_LABELS, monthLabel } from "./calc/day-summary";

// The history in words (US-06, FR-031): what an entry is about, the field and the old and new
// value formatted the Danish way, with amounts in kroner. The raw values stay in the response;
// this only adds the text the history page shows.

export type HistoryAction = "create" | "update" | "delete" | "close";

/** The part of a history entry (audit_log) the text is built from. */
export type RawEntry = {
  action: HistoryAction;
  entityType: string;
  /** YYYY-MM-DD, null for changes that only affect a month */
  openingDayDate: string | null;
  field: string | null;
  oldValue: unknown;
  newValue: unknown;
};

/**
 * What an entity is called after its newest change, e.g. the newest name of an event. Built by
 * identitiesFrom, so a correction of an amount still says which source or event it belongs to.
 */
export type EntityIdentity = {
  source?: string;
  name?: string;
  categoryId?: number;
  /** YYYY-MM-01 */
  month?: string;
};

export type HistoryNames = {
  categories: ReadonlyMap<number, string>;
  organizers: ReadonlyMap<number, string>;
  djs: ReadonlyMap<number, string>;
};

export type EntryText = {
  subject: string;
  fieldLabel: string | null;
  oldText: string | null;
  newText: string | null;
};

/** The entity types whose subject depends on an identity (source, name, category, month). */
export const IDENTITY_ENTITY_TYPES = ["revenue", "event", "expense", "fixed_cost"] as const;

type Values = Readonly<Record<string, unknown>>;
type Format = (value: unknown, names: HistoryNames) => string;

type FieldSpec = {
  label: string;
  format?: Format;
  /** Shown in the summary of a creation or deletion (default true) */
  summary?: boolean;
  /** The field holds the id(s) of organizers or DJs */
  refers?: "organizers" | "djs";
};

type EntitySpec = {
  /** In the order of the form; a summary lists the fields in this order */
  fields: Readonly<Record<string, FieldSpec>>;
  subject: (own: Values, identity: EntityIdentity | undefined, entry: RawEntry, names: HistoryNames) => string;
  /** A summary that is not the list of fields; null falls back to the list */
  summary?: (own: Values) => string | null;
};

const BLANK = "–";
const SUMMARY_TEXT_LENGTH = 80;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-\d{2}(-01)?$/;

function lookup<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

function isBlank(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value);
const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() !== "" ? value : undefined;
const isoMonth = (value: unknown): string | undefined =>
  typeof value === "string" && ISO_MONTH.test(value) ? value : undefined;

/** Any value in readable form: "–" for nothing, Ja/Nej, numbers and texts as they are. */
function plain(value: unknown): string {
  if (isBlank(value)) return BLANK;
  if (typeof value === "boolean") return value ? "Ja" : "Nej";
  if (typeof value === "number" || typeof value === "string") return String(value);
  return JSON.stringify(value);
}

const money: Format = (v) => (isWhole(v) ? formatOre(v) : plain(v));
const count: Format = (v) => (isWhole(v) ? formatCount(v) : plain(v));
const isoDate: Format = (v) => (typeof v === "string" && ISO_DATE.test(v) ? formatDate(v) : plain(v));
const month: Format = (v) => {
  const m = isoMonth(v);
  return m ? monthLabel(m) : plain(v);
};

function labelled(labels: Readonly<Record<string, string>>, none = BLANK): Format {
  return (v) => (isBlank(v) ? none : ((typeof v === "string" ? lookup(labels, v) : undefined) ?? plain(v)));
}

function named(list: keyof HistoryNames, unknownName: string, none = BLANK): Format {
  return (v, names) => (isBlank(v) ? none : isWhole(v) ? (names[list].get(v) ?? unknownName) : plain(v));
}

const lineup: Format = (v, names) => {
  if (!Array.isArray(v)) return isBlank(v) ? "Ingen" : plain(v);
  if (v.length === 0) return "Ingen";
  return v.map((id) => (isWhole(id) ? (names.djs.get(id) ?? "Ukendt DJ") : plain(id))).join(", ");
};

const category = named("categories", "Ukendt kategori");

function categoryName(id: number | undefined, names: HistoryNames): string | undefined {
  return id === undefined ? undefined : (names.categories.get(id) ?? "Ukendt kategori");
}

const ENTITIES: Readonly<Record<string, EntitySpec>> = {
  revenue: {
    fields: {
      source: { label: "Kilde", format: labelled(SOURCE_LABELS), summary: false },
      status: { label: "Status", format: labelled({ registered: "Registreret", closed: "Lukket", missing: "Mangler" }) },
      amountOre: { label: "Beløb", format: money },
      missingReason: { label: "Begrundelse" },
    },
    subject: (own, identity) => {
      const source = identity?.source ?? text(own.source);
      return (source ? lookup(SOURCE_LABELS, source) : undefined) ?? "Indtægt";
    },
    summary: (own) => {
      if (own.status === "registered" && isWhole(own.amountOre)) return formatOre(own.amountOre);
      if (own.status === "closed") return `Lukket (${formatOre(0)})`;
      if (own.status === "missing") {
        const reason = text(own.missingReason)?.trim();
        return reason ? `Mangler: ${reason}` : "Mangler";
      }
      return null;
    },
  },
  guest_counts: {
    fields: Object.fromEntries(GUEST_CATEGORIES.map((c) => [c.key, { label: c.label, format: count }])),
    subject: () => "Gæstetal",
  },
  cash_count: {
    fields: {
      differenceOre: { label: "Kassedifference", format: money },
      floatStartOre: { label: "Byttepenge ved start", format: money },
      cashTotalOre: { label: "Kontant i alt", format: money },
    },
    subject: () => "Kasseopgørelse",
  },
  night_report: {
    fields: {
      moodScore: { label: "Stemning", format: (v) => (isWhole(v) ? `${v} af 5` : plain(v)) },
      moodComment: { label: "Kommentar til stemningen" },
      narrative: { label: "Aftenens forløb" },
      problems: { label: "Problemer" },
      damages: { label: "Skader" },
      followUpNotes: { label: "Noter til opfølgning" },
    },
    subject: () => "Night report",
  },
  opening_day: {
    fields: {
      date: { label: "Dato", format: isoDate, summary: false },
      ageLimit: { label: "Aldersgrænse", format: (v) => (isWhole(v) ? `${v} år` : plain(v)) },
      entrancePriceOre: { label: "Entrépris", format: money },
      specialCondition: { label: "Særlige forhold", format: labelled(SPECIAL_CONDITION_LABELS, "Intet") },
      specialConditionNote: { label: "Note om særlige forhold" },
      status: { label: "Status", format: labelled({ planned: "Planlagt", closed: "Afsluttet" }), summary: false },
    },
    subject: (own, _identity, entry) => {
      const date = entry.openingDayDate ?? (typeof own.date === "string" && ISO_DATE.test(own.date) ? own.date : null);
      return date ? `Åbningsdag ${formatDate(date)}` : "Åbningsdag";
    },
  },
  event: {
    fields: {
      name: { label: "Navn" },
      type: { label: "Type", format: labelled(EVENT_TYPE_LABELS) },
      genre: { label: "Genre" },
      organizerId: { label: "Arrangør", format: named("organizers", "Ukendt arrangør", "Ingen"), refers: "organizers" },
      position: { label: "Rækkefølge", format: (v) => (isWhole(v) ? String(v + 1) : plain(v)), summary: false },
      djIds: { label: "Lineup", format: lineup, refers: "djs" },
    },
    subject: (own, identity) => {
      const name = identity?.name ?? text(own.name);
      return name ? `Event: ${name}` : "Event";
    },
  },
  expense: {
    fields: {
      date: { label: "Dato", format: isoDate, summary: false },
      categoryId: { label: "Kategori", format: category, summary: false },
      amountOre: { label: "Beløb", format: money },
      description: { label: "Beskrivelse" },
      djId: { label: "DJ", format: named("djs", "Ukendt DJ", "Ingen"), refers: "djs" },
      allocationGroupId: {
        label: "Fordeling",
        format: (v) => (isBlank(v) ? "Kun denne aften" : "Fordelt på flere aftener"),
      },
    },
    subject: (own, identity, _entry, names) => {
      const name = categoryName(identity?.categoryId ?? (isWhole(own.categoryId) ? own.categoryId : undefined), names);
      return name ? `Udgift: ${name}` : "Udgift";
    },
  },
  fixed_cost: {
    fields: {
      month: { label: "Måned", format: month, summary: false },
      categoryId: { label: "Kategori", format: category, summary: false },
      amountOre: { label: "Beløb", format: money },
      note: { label: "Note" },
    },
    subject: (own, identity, _entry, names) => {
      const name = categoryName(identity?.categoryId ?? (isWhole(own.categoryId) ? own.categoryId : undefined), names);
      const m = identity?.month ?? isoMonth(own.month);
      const subject = name ? `Fast udgift: ${name}` : "Fast udgift";
      return m ? `${subject} (${monthLabel(m)})` : subject;
    },
  },
};

function asValues(value: unknown): Values {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Values) : {};
}

/** The entity's own values in the entry: what was created or deleted, or the changed field. */
function ownValues(entry: RawEntry): Values {
  if (entry.action === "delete") return asValues(entry.oldValue);
  if (entry.action === "update") return entry.field === null ? {} : { [entry.field]: entry.newValue };
  return asValues(entry.newValue);
}

function formatField(spec: EntitySpec | undefined, field: string, value: unknown, names: HistoryNames): string {
  const format = (spec ? lookup(spec.fields, field)?.format : undefined) ?? plain;
  return format(value, names);
}

function shorten(value: string): string {
  return value.length > SUMMARY_TEXT_LENGTH ? `${value.slice(0, SUMMARY_TEXT_LENGTH - 1).trimEnd()}…` : value;
}

/** "Label: value · Label: value" in the order of the form; empty values are left out. */
function summarize(spec: EntitySpec | undefined, values: Values, names: HistoryNames): string {
  const special = spec?.summary?.(values);
  if (special) return special;

  const known = spec ? Object.keys(spec.fields) : [];
  const others = Object.keys(values)
    .filter((key) => !known.includes(key))
    .sort();
  const parts = [...known, ...others]
    .filter((key) => Object.prototype.hasOwnProperty.call(values, key) && !isBlank(values[key]))
    .filter((key) => (spec ? lookup(spec.fields, key)?.summary : undefined) !== false)
    .map((key) => {
      const label = (spec ? lookup(spec.fields, key)?.label : undefined) ?? key;
      return `${label}: ${shorten(formatField(spec, key, values[key], names))}`;
    });
  return parts.length > 0 ? parts.join(" · ") : BLANK;
}

/** The text of one history entry: subject, field and old → new value. */
export function describeEntry(entry: RawEntry, identity: EntityIdentity | undefined, names: HistoryNames): EntryText {
  const spec = lookup(ENTITIES, entry.entityType);
  const own = ownValues(entry);
  const subject = spec ? spec.subject(own, identity, entry, names) : entry.entityType;

  switch (entry.action) {
    case "create":
      return { subject, fieldLabel: null, oldText: null, newText: summarize(spec, own, names) };
    case "delete":
      return { subject, fieldLabel: null, oldText: summarize(spec, own, names), newText: null };
    case "close":
      return { subject, fieldLabel: "Status", oldText: "Planlagt", newText: "Afsluttet" };
    case "update": {
      if (entry.field === null) {
        return { subject, fieldLabel: null, oldText: plain(entry.oldValue), newText: plain(entry.newValue) };
      }
      return {
        subject,
        fieldLabel: (spec ? lookup(spec.fields, entry.field)?.label : undefined) ?? entry.field,
        oldText: formatField(spec, entry.field, entry.oldValue, names),
        newText: formatField(spec, entry.field, entry.newValue, names),
      };
    }
  }
}

/** The key of an entity in the map from identitiesFrom. */
export function identityKey(entityType: string, entityId: string): string {
  return `${entityType}:${entityId}`;
}

/**
 * Folds the entries of each entity, oldest first, into what it is called after the newest
 * change: its revenue source, name, category and month.
 */
export function identitiesFrom(entries: readonly (RawEntry & { entityId: string })[]): Map<string, EntityIdentity> {
  const identities = new Map<string, EntityIdentity>();
  for (const entry of entries) {
    const values = ownValues(entry);
    const key = identityKey(entry.entityType, entry.entityId);
    const identity: EntityIdentity = { ...identities.get(key) };
    const source = text(values.source);
    const name = text(values.name);
    const m = isoMonth(values.month);
    if (source) identity.source = source;
    if (name) identity.name = name;
    if (isWhole(values.categoryId)) identity.categoryId = values.categoryId;
    if (m) identity.month = m;
    identities.set(key, identity);
  }
  return identities;
}

/** The organizers and DJs the entries refer to, so their names can be looked up. */
export function referencedIds(entries: readonly RawEntry[]): { organizers: number[]; djs: number[] } {
  const ids = { organizers: new Set<number>(), djs: new Set<number>() };
  for (const entry of entries) {
    const spec = lookup(ENTITIES, entry.entityType);
    if (!spec) continue;
    const candidates: Values[] =
      entry.action === "update"
        ? entry.field === null
          ? []
          : [{ [entry.field]: entry.oldValue }, { [entry.field]: entry.newValue }]
        : [asValues(entry.oldValue), asValues(entry.newValue)];
    for (const values of candidates) {
      for (const [field, value] of Object.entries(values)) {
        const refers = lookup(spec.fields, field)?.refers;
        if (!refers) continue;
        for (const id of Array.isArray(value) ? value : [value]) {
          if (isWhole(id)) ids[refers].add(id);
        }
      }
    }
  }
  return { organizers: [...ids.organizers], djs: [...ids.djs] };
}
