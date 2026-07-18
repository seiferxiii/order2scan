import { authTables } from "@convex-dev/auth/server";
import { defineSchema } from "convex/server";

import { scan2orderTables } from "./scan2order/schema";

export default defineSchema({
  ...authTables,
  ...scan2orderTables,
});
