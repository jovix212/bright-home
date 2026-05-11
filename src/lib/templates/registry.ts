import type { TemplateDefinition } from "./types";
import { brightHomeClassic } from "./brighthome-classic";

// Add new templates here. Owner can pick any registered template per invoice
// (or set a default in OrgSettings.defaultTemplate).
export const templates: Record<string, TemplateDefinition> = {
  [brightHomeClassic.key]: brightHomeClassic,
};

export function getTemplate(key: string): TemplateDefinition {
  return templates[key] ?? brightHomeClassic;
}

export function listTemplates(): TemplateDefinition[] {
  return Object.values(templates);
}
