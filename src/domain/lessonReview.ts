// What the owner has said about each study page (C63). The same code is used by the admin screen and
// by scripts/lesson-reviews.mjs, which the study page maker reads the requests with.
export type LessonDevice = 'phone' | 'pc';
export type LessonReview = { lessonId: string; mark: string; device: LessonDevice; result: 'ok' | 'fix' | 'none'; page: number; note: string; at: string };
export type LessonState = 'unchecked' | 'ok' | 'fix' | 'changed';

// A short mark of the text and figures of a page. It only tells two versions apart.
export function lessonMark(lesson: unknown) {
  const text = JSON.stringify(lesson);
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b ^ code, 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** What one device says about the page as it is now. A page changed since the press is looked at again. */
export function lessonState(review: LessonReview | undefined, mark: string): LessonState {
  if (!review || review.result === 'none') return 'unchecked';
  return review.mark === mark ? review.result : 'changed';
}
