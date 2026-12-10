import type { Metadata } from "next";

/**
 * Every page title ends with the club's name, so a title says which page it is and where it
 * belongs (WCAG 2.4.2). The root layout sets this template.
 */
export const TITLE_TEMPLATE = "%s – Natklubben";

/**
 * The title of a layout whose child segments set titles of their own. Next.js applies a
 * `title.template` only to the segments below the layout that defines it, and a plain string
 * title in a layout clears the template for those segments. Such a layout therefore states the
 * template again.
 */
export function sectionTitle(title: string): Metadata["title"] {
  return { default: title, template: TITLE_TEMPLATE };
}
