// Puts mentions and changes to watched work in the notification bell, including ones that arrive by sync.
import { useEffect } from "react";
import { useWorkspace } from "./workspace.js";
import { addNotification } from "../../../dist/features/notification-data.js";
import { taskNotices } from "../../../dist/features/task-details.js";

export function useTaskNotices() {
  const workspace = useWorkspace(), me = workspace?.profile?.displayName || "You";
  useEffect(() => {
    // addNotification remembers ids, so each notice appears once. Older than a week is not news.
    for (const notice of taskNotices(workspace || {}, me, Date.now() - 7 * 86_400_000)) addNotification({ ...notice, kind: "task" });
  }, [workspace?.tasks, me]);
}
