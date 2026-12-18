// Puts mentions, watched-work updates (signed-in only) and local due-date reminders in the notification bell.
import { useEffect } from "react";
import { useWorkspace } from "./workspace.js";
import { addNotification } from "../../../dist/features/notification-data.js";
import { taskNotices } from "../../../dist/features/task-details.js";
import { signedInAccount } from "../../../dist/features/cloud/account-session.js";
import { currentPlan } from "../../../dist/features/plans.js";
import { calendarDate, shiftDay, validCalendarDay } from "../pages/calendar/calendarModel.js";

export function useTaskNotices() {
  const workspace = useWorkspace(), me = workspace?.profile?.displayName || "You";
  useEffect(() => {
    const signedIn = signedInAccount();
    const allowEveryone = !!signedIn && (currentPlan().priceCents || 0) > 0;
    if (signedIn) {
      // Never notify guests for @mentions; addNotification remembers ids so each notice fires once.
      for (const notice of taskNotices(workspace || {}, me, Date.now() - 7 * 86_400_000, { allowEveryone, includeNotes: true })) {
        addNotification({ kind: "task", ...notice });
      }
    }
    // Due-date reminders use local calendar days so timezone offsets never shift due dates.
    const today = calendarDate(new Date());
    const tomorrow = shiftDay(today, 1);
    for (const task of workspace?.tasks || []) {
      if (!task || task.status === "Done" || !validCalendarDay(task.due)) continue;
      if (task.assignee && task.assignee !== "Unassigned" && task.assignee !== "You" && task.assignee !== me) continue;
      let label = "", bucket = "";
      if (task.due < today) { label = "Overdue"; bucket = "overdue"; }
      else if (task.due === today) { label = "Due today"; bucket = "today"; }
      else if (task.due === tomorrow) { label = "Due tomorrow"; bucket = "tomorrow"; }
      if (!bucket) continue;
      addNotification({
        id: `due:${task.id}:${task.due}:${bucket}`,
        kind: "reminder",
        title: `${label}: ${task.title}`,
        body: `Scheduled for ${task.due}`,
        href: `/project/${encodeURIComponent(task.project)}/calendar`,
        actor: "Reminder",
        mine: false,
      });
    }
  }, [workspace?.tasks, workspace?.notes, me]);
}
