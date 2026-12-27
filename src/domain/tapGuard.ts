/** When a tap replaces the button under the finger (grade → next, next → grade),
 * the second tap of a quick double tap must not press the new button: a child
 * would skip the answer and its explanation without seeing them.
 */
export function createTapGuard(ms = 600, now: () => number = Date.now) {
  let changedAt = -Infinity;
  return {
    mark() { changedAt = now(); },
    blocks() { return now() - changedAt < ms; },
  };
}
