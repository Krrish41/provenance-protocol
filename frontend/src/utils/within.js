/** Waits for a promise, but not longer than this. So whatever a page waits for ends in an answer. */
export function within(milliseconds, promise, text = 'No answer in time') {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(text)), milliseconds); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}
