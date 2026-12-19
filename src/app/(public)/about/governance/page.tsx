import { redirect } from "next/navigation";

// This section now lives on the main About page, which is edited in Admin → About.
export default function AboutGovernancePage() {
  redirect("/about#governance");
}
