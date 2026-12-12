import type { Homework } from "./types";

export interface HomeworkGroups {
  overdue: Homework[];
  upcoming: Homework[];
  completed: Homework[];
}

const byDue = (a: Homework, b: Homework) => a.dueDate.localeCompare(b.dueDate);

/** Splits homework into overdue, upcoming and completed, each sorted by due date. */
export function groupHomework(items: Homework[], today: string): HomeworkGroups {
  const open = items.filter((h) => !h.completed);
  return {
    overdue: open.filter((h) => h.dueDate < today).toSorted(byDue),
    upcoming: open.filter((h) => h.dueDate >= today).toSorted(byDue),
    completed: items.filter((h) => h.completed).toSorted((a, b) => byDue(b, a)),
  };
}
