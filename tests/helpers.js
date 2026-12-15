export function fakeFetch(replies) {
  const calls = [];

  const fn = async (url, options = {}) => {
    calls.push({ url, options });
    const next = replies.shift();
    if (!next) {
      throw new Error(`Unexpected request to ${url}`);
    }
    return new Response(JSON.stringify(next.body), {
      status: next.status ?? 200,
      headers: next.headers,
    });
  };

  fn.calls = calls;
  return fn;
}

export function recordingSleep() {
  const waits = [];
  const fn = async (ms) => {
    waits.push(ms);
  };
  fn.waits = waits;
  return fn;
}
