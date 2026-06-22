import type { Dashboard } from "@acute/shared";
import raw from "@data/dashboard.json";

export const dashboard = raw as unknown as Dashboard;
