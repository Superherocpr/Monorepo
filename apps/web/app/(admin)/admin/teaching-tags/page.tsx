/**
 * Teaching Tags Page
 * Route: /admin/teaching-tags
 * Called by: Admin sidebar nav (Team section)
 * Auth: manager, super_admin (honors view-as). Everyone else is sent back to /admin.
 *
 * Lists every active instructor, manager and super admin with the classes they
 * can teach, and lets a manager or super admin grant or remove the ACLS tag.
 * Tags decide who is offered, and may claim, open classes (a cancelled class
 * reopened for claiming, or a customer-class-request offer). Every teaching
 * role can teach BLS classes; ACLS also covers BLS; super admins can teach
 * everything and are shown for reference only. See lib/teaching-tags.ts.
 */

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { getAdminActor } from "@/lib/auth/effective-role";
import { TEACHING_ROLES } from "@/lib/auth/view-as-constants";
import { loadTeachingTags } from "@/lib/teaching-tags";
import TeachingTagsClient, { type TeachingTagsMember } from "./_components/TeachingTagsClient";

export const metadata = { title: "Teaching Tags" };

/** Server component: loads active teaching staff and their stored tags. */
export default async function TeachingTagsPage() {
  const actor = await getAdminActor();
  if (!actor || (actor.effectiveRole !== "manager" && actor.effectiveRole !== "super_admin")) {
    redirect("/admin");
  }

  const admin = await createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id, first_name, last_name, email, role")
    .in("role", [...TEACHING_ROLES])
    .eq("deactivated", false)
    .eq("archived", false)
    .order("last_name");

  if (error) {
    console.error("[admin/teaching-tags] Failed to load staff.", error);
  }

  const staff = (data ?? []) as Omit<TeachingTagsMember, "tags">[];
  const tagsByProfile = await loadTeachingTags(
    admin,
    staff.filter((p) => p.role !== "super_admin").map((p) => p.id)
  );

  const members: TeachingTagsMember[] = staff.map((p) => ({
    ...p,
    tags: tagsByProfile.get(p.id) ?? [],
  }));

  return <TeachingTagsClient members={members} />;
}
