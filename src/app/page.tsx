import { redirect } from "next/navigation";
import { getCurrentAppUser } from "@/lib/auth";
import { rolePath } from "@/lib/types";

/**
 * The public marketing site lives at www.penned.io.
 * app.penned.io is only the dashboard, so the root just sends people to log in
 * (or straight to their workspace if they're already signed in).
 */
export default async function Home() {
  const user = await getCurrentAppUser();
  redirect(user ? rolePath(user.role) : "/sign-in");
}
