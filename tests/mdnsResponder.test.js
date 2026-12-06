const assert = require("node:assert/strict");
const test = require("node:test");
const { buildMdnsReply } = require("../src/server/mdnsResponder");

const hostname = "intercom.local";
const name = Buffer.from("\x08intercom\x05local\x00");
const mixedCaseName = Buffer.from("\x08InterCom\x05Local\x00");
const ipv4 = "192.168.0.10";
const transactionId = 0x1234;

function query({ qclass = 1, probe = false, extraQuestion = false } = {}) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(transactionId, 0);
  header.writeUInt16BE(extraQuestion ? 2 : 1, 4);
  header.writeUInt16BE(probe ? 1 : 0, 8);
  const typeAndClass = Buffer.alloc(4);
  typeAndClass.writeUInt16BE(1, 0);
  typeAndClass.writeUInt16BE(qclass, 2);
  const question = Buffer.concat([mixedCaseName, typeAndClass]);
  const compressedQuestion = Buffer.from([0xc0, 12, 0, 28, 0, 1]);
  const parts = [header, question];
  if (extraQuestion) parts.push(compressedQuestion);
  if (probe) {
    // The probe proposes an A record in its Authority section.
    parts.push(Buffer.from([0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 120, 0, 4, 192, 168, 0, 20]));
  }
  return Buffer.concat(parts);
}

function assertResponse(packet, { id = 0, questions = 0, questionBytes = 0, recordClass = 0x8001, ttl = 120 } = {}) {
  assert.equal(packet.readUInt16BE(0), id);
  assert.equal(packet.readUInt16BE(2), 0x8400);
  assert.equal(packet.readUInt16BE(4), questions);
  assert.equal(packet.readUInt16BE(6), 1);
  const answer = 12 + questionBytes;
  assert.deepEqual(packet.subarray(answer, answer + name.length), name);
  const record = answer + name.length;
  assert.equal(packet.readUInt16BE(record), 1);
  assert.equal(packet.readUInt16BE(record + 2), recordClass);
  assert.equal(packet.readUInt32BE(record + 4), ttl);
  assert.equal(packet.readUInt16BE(record + 8), 4);
  assert.deepEqual([...packet.subarray(record + 10)], [192, 168, 0, 10]);
}

test("normal multicast replies contain answers immediately after the header", () => {
  const reply = buildMdnsReply(query(), 5353, hostname, () => [ipv4], 100);
  assert.equal(reply.unicast, false);
  assertResponse(reply.packet);
});

test("a QU query refreshes peer caches via multicast when the record has not been advertised recently", () => {
  const request = query({ qclass: 0x8001 });
  const advertised = { addressSet: ipv4, sentAt: 100 };
  for (const previous of [undefined, advertised, { addressSet: "192.168.0.20", sentAt: 29999 }]) {
    const reply = buildMdnsReply(request, 5353, hostname, () => [ipv4], 30100, previous);
    assert.equal(reply.unicast, false);
    assertResponse(reply.packet);
  }
});

test("a QU query uses the native mDNS format when answering by unicast", () => {
  const reply = buildMdnsReply(query({ qclass: 0x8001 }), 5353, hostname, () => [ipv4], 30099, {
    addressSet: ipv4,
    sentAt: 100,
  });
  assert.equal(reply.unicast, true);
  assertResponse(reply.packet);
});

test("a QU probe can request unicast before the record is advertised", () => {
  const reply = buildMdnsReply(query({ qclass: 0x8001, probe: true }), 5353, hostname, () => [ipv4], 100);
  assert.equal(reply.unicast, true);
  assertResponse(reply.packet);
});

test("legacy queries receive unicast responses with their original ID and question bytes", () => {
  const request = query({ extraQuestion: true });
  const { packet, unicast } = buildMdnsReply(request, 54545, hostname, () => [ipv4], 100);
  assert.equal(unicast, true);
  assertResponse(packet, {
    id: transactionId,
    questions: 2,
    questionBytes: request.length - 12,
    recordClass: 1,
    ttl: 10,
  });
  assert.deepEqual(packet.subarray(12, request.length), request.subarray(12));
});
