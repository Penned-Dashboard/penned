import { redirect } from "next/navigation";

/** Marketing pages live on www.penned.io, not in the dashboard app. */
export default function AboutPage() {
  redirect("/sign-in");
}
