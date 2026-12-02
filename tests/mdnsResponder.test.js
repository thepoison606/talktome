const assert = require("node:assert/strict");
const test = require("node:test");
const { buildMdnsReply } = require("../src/server/mdnsResponder");

const hostname = "intercom.local";
const name = Buffer.from("\x08intercom\x05local\x00");
const mixedCaseName = Buffer.from("\x08InterCom\x05Local\x00");
const ipv4 = "192.168.0.10";
const transactionId = 0x1234;

function query({ qclass = 1, probe = false, extraQuestion = false, type = 1 } = {}) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(transactionId, 0);
  header.writeUInt16BE(extraQuestion ? 2 : 1, 4);
  header.writeUInt16BE(probe ? 1 : 0, 8);
  const typeAndClass = Buffer.alloc(4);
  typeAndClass.writeUInt16BE(type, 0);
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

function assertHeader(packet, { id = 0, questions = 0, answers = 1 } = {}) {
  assert.equal(packet.readUInt16BE(0), id);
  assert.equal(packet.readUInt16BE(2), 0x8400);
  assert.equal(packet.readUInt16BE(4), questions);
  assert.equal(packet.readUInt16BE(6), answers);
}

// Checks the A record at `offset` and returns the offset after it.
function assertARecord(packet, offset, { recordClass = 0x8001, ttl = 120 } = {}) {
  assert.deepEqual(packet.subarray(offset, offset + name.length), name);
  const record = offset + name.length;
  assert.equal(packet.readUInt16BE(record), 1);
  assert.equal(packet.readUInt16BE(record + 2), recordClass);
  assert.equal(packet.readUInt32BE(record + 4), ttl);
  assert.equal(packet.readUInt16BE(record + 8), 4);
  assert.deepEqual([...packet.subarray(record + 10, record + 14)], [192, 168, 0, 10]);
  return record + 14;
}

// Checks an NSEC record that lists only A and returns the offset after it.
function assertNsecRecord(packet, offset, { recordClass = 0x8001, ttl = 120 } = {}) {
  assert.deepEqual(packet.subarray(offset, offset + name.length), name);
  const record = offset + name.length;
  const rdata = Buffer.concat([name, Buffer.from([0x00, 0x01, 0x40])]);
  assert.equal(packet.readUInt16BE(record), 47);
  assert.equal(packet.readUInt16BE(record + 2), recordClass);
  assert.equal(packet.readUInt32BE(record + 4), ttl);
  assert.equal(packet.readUInt16BE(record + 8), rdata.length);
  assert.deepEqual(packet.subarray(record + 10, record + 10 + rdata.length), rdata);
  return record + 10 + rdata.length;
}

function assertResponse(packet, { id = 0, questions = 0, questionBytes = 0, recordClass = 0x8001, ttl = 120 } = {}) {
  assertHeader(packet, { id, questions });
  const end = assertARecord(packet, 12 + questionBytes, { recordClass, ttl });
  assert.equal(end, packet.length);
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
  // The second question asks for AAAA and is answered with an NSEC record.
  const request = query({ extraQuestion: true });
  const { packet, unicast } = buildMdnsReply(request, 54545, hostname, () => [ipv4], 100);
  assert.equal(unicast, true);
  assertHeader(packet, { id: transactionId, questions: 2, answers: 2 });
  assert.deepEqual(packet.subarray(12, request.length), request.subarray(12));
  const afterA = assertARecord(packet, request.length, { recordClass: 1, ttl: 10 });
  const end = assertNsecRecord(packet, afterA, { recordClass: 1, ttl: 10 });
  assert.equal(end, packet.length);
});

test("an AAAA query is answered with an NSEC record that lists only A", () => {
  const reply = buildMdnsReply(query({ type: 28 }), 5353, hostname, () => [ipv4], 100);
  assert.equal(reply.unicast, false);
  assertHeader(reply.packet);
  assert.equal(assertNsecRecord(reply.packet, 12), reply.packet.length);
});

test("an NSEC-only multicast reply does not count as advertising the addresses", () => {
  const reply = buildMdnsReply(query({ type: 28 }), 5353, hostname, () => [ipv4], 100);
  assert.equal(reply.addressSet, null);
  assert.equal(buildMdnsReply(query(), 5353, hostname, () => [ipv4], 100).addressSet, ipv4);
});

test("other record types and other names are not answered", () => {
  assert.equal(buildMdnsReply(query({ type: 16 }), 5353, hostname, () => [ipv4], 100), null);
  assert.equal(buildMdnsReply(query({ type: 28 }), 5353, "other.local", () => [ipv4], 100), null);
  assert.equal(buildMdnsReply(query({ type: 28 }), 5353, hostname, () => [], 100), null);
});
