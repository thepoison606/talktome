const assert = require("node:assert/strict");
const test = require("node:test");
const { createTalkInputOrderGuard } = require("../src/server/talkInputOrder");

function guardAt(start = 1000) {
  let time = start;
  const guard = createTalkInputOrderGuard({ windowMs: 5000, now: () => time });
  return { guard, advance(ms) { time += ms; } };
}

test("press and release in order are both dispatched", () => {
  const { guard } = guardAt();
  assert.equal(guard.shouldDispatch(4, "press", "key-1"), true);
  assert.equal(guard.shouldDispatch(4, "release", "key-1"), true);
  assert.equal(guard.shouldDispatch(4, "press", "key-1"), true);
});

test("a press that arrives after its own release is dropped", () => {
  const { guard, advance } = guardAt();
  assert.equal(guard.shouldDispatch(4, "release", "key-1"), true);
  advance(2700);
  assert.equal(guard.shouldDispatch(4, "press", "key-1"), false);
  // The early release is consumed: the next real press works again.
  assert.equal(guard.shouldDispatch(4, "press", "key-1"), true);
});

test("an early release expires after the window", () => {
  const { guard, advance } = guardAt();
  guard.shouldDispatch(4, "release", "key-1");
  advance(5001);
  assert.equal(guard.shouldDispatch(4, "press", "key-1"), true);
});

test("keys and users are tracked independently", () => {
  const { guard } = guardAt();
  guard.shouldDispatch(4, "release", "key-1");
  assert.equal(guard.shouldDispatch(4, "press", "key-2"), true);
  assert.equal(guard.shouldDispatch(5, "press", "key-1"), true);
  assert.equal(guard.shouldDispatch(4, "press", "key-1"), false);
});

test("commands without an input key or other actions are never dropped", () => {
  const { guard } = guardAt();
  guard.shouldDispatch(4, "release", null);
  assert.equal(guard.shouldDispatch(4, "press", null), true);
  guard.shouldDispatch(4, "release", "key-1");
  assert.equal(guard.shouldDispatch(4, "lock-toggle", "key-1"), true);
  assert.equal(guard.shouldDispatch(4, "press", "key-1"), false);
});
