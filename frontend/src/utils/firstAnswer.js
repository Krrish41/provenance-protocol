const GIVE_UP_AFTER = 60_000; // long enough for a large picture on a slow connection

/**
 * Loads from the first source. The next one is started as well when a source fails or has not
 * answered after `patience` ms. The first good answer wins and the others are stopped.
 * It fails when all sources fail, or when none has answered a minute after the last one was started.
 * An error for which `isFinal` is true is an answer too: asking elsewhere would not change it.
 */
export function firstAnswer(sources, load, patience, isFinal = () => false) {
  return new Promise((resolve, reject) => {
    const others = new AbortController();
    let next = 0;
    let running = 0;
    let timer;

    const finish = (settle, result) => {
      clearTimeout(timer);
      settle(result);
      others.abort();
    };

    const startNext = () => {
      clearTimeout(timer);
      if (next === sources.length) return finish(reject, new Error('No address has answered'));
      const source = sources[next++];
      running++;
      timer = setTimeout(startNext, next < sources.length ? patience : GIVE_UP_AFTER);
      load(source, others.signal).then(
        (answer) => finish(resolve, answer),
        (error) => {
          running--;
          if (others.signal.aborted) return;
          if (isFinal(error)) finish(reject, error);
          else if (next < sources.length) startNext();
          else if (running === 0) finish(reject, error);
        },
      );
    };

    startNext();
  });
}
