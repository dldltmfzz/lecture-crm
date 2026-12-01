import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createTaskStore } from "./task-store";

// Explicitly disabled by default. Do not enable before the reviewed SQL, backup,
// permissions, and integration tests are complete. This is not a public endpoint.
export function createSupabaseOfficeTaskStore() {
  if (process.env.OFFICE_STORAGE_ENABLED !== "true") throw Error("OFFICE_STORAGE_DISABLED");
  const client = createAdminClient();
  return createTaskStore(async (name, args) => {
    const { data, error } = await client.rpc(name, args);
    return { data, error };
  }, async () => {
    // Server session/profile lookup only; never trust a request's actor parameter.
    const profile = await getCurrentProfile();
    if (!profile) return null;
    return {
      auth_user_id: profile.auth_user_id,
      job_role: profile.job_role,
      permission_level: profile.permission_level,
      account_status: profile.account_status
    };
  });
}
