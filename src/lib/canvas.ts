// Canvas course links: each class is matched to its own course by the student, never guessed.
export const CANVAS_HOST = "sydneyboyshigh.instructure.com";
export const CANVAS_HOME = `https://${CANVAS_HOST}/`;
export const CANVAS_EXAMPLE = `https://${CANVAS_HOST}/courses/4348`;
export const NO_CANVAS_LINK = "No Canvas course link has been added for this class yet.";

export type CanvasParse = { ok: true; courseId: string; url: string } | { ok: false; error: string };

/** Reads a pasted Canvas address and keeps only the course it points to. */
export function parseCanvasCourseUrl(input: string): CanvasParse {
  const text = input.trim();
  if (!text) return { ok: false, error: "Paste the address of the Canvas course." };
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return { ok: false, error: `That isn't a web address. It should look like ${CANVAS_EXAMPLE}` };
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.hostname.toLowerCase() !== CANVAS_HOST || url.port !== "") {
    return { ok: false, error: `That address isn't on ${CANVAS_HOST}.` };
  }
  const match = /^\/courses\/(\d+)(?:\/|$)/.exec(url.pathname);
  const courseId = match?.[1];
  if (!courseId) return { ok: false, error: `That address has no course number. It should look like ${CANVAS_EXAMPLE}` };
  return { ok: true, courseId, url: `https://${CANVAS_HOST}/courses/${courseId}` };
}

/** How a class is recognised from one timetable to the next: its name, ignoring case and spacing. */
export const classKey = (title: string): string => title.trim().toLowerCase().replace(/\s+/g, " ");
