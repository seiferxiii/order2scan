import { authTables } from "@convex-dev/auth/server";
import { defineSchema } from "convex/server";

import { scan2orderTables } from "./scan2order/schema";
import { tasks } from "./tasks/schema";

export default defineSchema({
  ...authTables,
  ...scan2orderTables,
  tasks,
});
