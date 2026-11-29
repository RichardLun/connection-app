// Connects the app to the Supabase database.
// Richard set this up. If something here needs to change, ask him.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

export { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY };

// A signed-in leader stays signed in on that device. Sign-in links (Google,
// password reset) come back with the session in the address, which this
// picks up. "implicit" lets a reset link work on any device, not only the
// one that asked for it.
export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { flowType: "implicit" },
});
