import { redirect } from "next/navigation";

// /settings on its own opens the first settings tab.
export default function SettingsIndex() { redirect("/settings/org"); }
