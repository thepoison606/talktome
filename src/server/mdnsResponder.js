const { isIPv4 } = require("node:net");

const MDNS_PORT = 5353;
const RECORD_TTL = 120;
const CLASS_IN = 0x0001;
const TYPE_A = 0x0001;
const TYPE_ANY = 0x00ff;
const UNICAST_BIT = 0x8000;

function encodeDnsName(name) {
  const labels = name.split(".").filter(Boolean);
  const parts = [];

  for (const label of labels) {
    const buf = Buffer.from(label, "utf8");
    const len = Buffer.alloc(1);
    len[0] = buf.length;
    parts.push(len, buf);
  }

  parts.push(Buffer.from([0x00]));
  return Buffer.concat(parts);
}

function decodeDnsName(buffer, offset, depth = 0) {
  if (depth > 10 || offset >= buffer.length) {
    return null;
  }

  const labels = [];
  let idx = offset;

  while (idx < buffer.length) {
    const len = buffer[idx];

    if (len === 0) {
      idx += 1;
      return { name: labels.join("."), nextOffset: idx };
    }

    if ((len & 0xc0) === 0xc0) {
      if (idx + 1 >= buffer.length) {
        return null;
      }

      const pointer = ((len & 0x3f) << 8) | buffer[idx + 1];
      if (pointer < 12 || pointer >= idx) {
        return null;
      }
      const result = decodeDnsName(buffer, pointer, depth + 1);
      if (!result) {
        return null;
      }

      const pointerLabels = result.name ? result.name.split(".") : [];
      const combined = labels.concat(pointerLabels.filter(Boolean));
      return { name: combined.join("."), nextOffset: idx + 2 };
    }

    const end = idx + 1 + len;
    if (len > 63 || end > buffer.length) {
      return null;
    }

    labels.push(buffer.toString("utf8", idx + 1, end));
    idx = end;
  }

  return null;
}

function buildMdnsReply(message, sourcePort, hostname, getAddresses, now, lastMulticast) {
  if (message.length < 12 || (message.readUInt16BE(2) & 0xf800) !== 0) {
    return null;
  }

  const questionCount = message.readUInt16BE(4);
  let offset = 12;
  let matched = false;
  let multicastRequested = false;
  for (let i = 0; i < questionCount; i += 1) {
    const question = decodeDnsName(message, offset);
    if (!question || question.nextOffset + 4 > message.length) {
      return null;
    }

    const type = message.readUInt16BE(question.nextOffset);
    const qclass = message.readUInt16BE(question.nextOffset + 2);
    offset = question.nextOffset + 4;
    if (question.name.toLowerCase() === hostname && (type === TYPE_A || type === TYPE_ANY)) {
      matched = true;
      multicastRequested ||= (qclass & UNICAST_BIT) === 0;
    }
  }
  if (!matched) {
    return null;
  }

  const addresses = getAddresses().filter(isIPv4);
  if (!addresses.length) {
    return null;
  }

  const addressSet = [...addresses].sort().join(",");
  const legacy = sourcePort !== MDNS_PORT;
  const probe = message.readUInt16BE(8) > 0;
  // A regular QU query refreshes peer caches via multicast if the records
  // have not been multicast on this interface within a quarter of their TTL.
  const recentlyMulticast = lastMulticast?.addressSet === addressSet
    && now - lastMulticast.sentAt < RECORD_TTL * 1000 / 4;
  const unicast = legacy || (!multicastRequested && (probe || recentlyMulticast));
  const header = Buffer.alloc(12);
  header.writeUInt16BE(0x8400, 2); // Standard authoritative response
  header.writeUInt16BE(addresses.length, 6);

  const parts = [header];
  if (legacy) {
    header.writeUInt16BE(message.readUInt16BE(0), 0);
    header.writeUInt16BE(questionCount, 4);
    parts.push(message.subarray(12, offset));
  }

  const answerName = encodeDnsName(hostname);
  for (const address of addresses) {
    const record = Buffer.alloc(14);
    record.writeUInt16BE(TYPE_A, 0);
    record.writeUInt16BE(legacy ? CLASS_IN : (CLASS_IN | UNICAST_BIT), 2);
    record.writeUInt32BE(legacy ? 10 : RECORD_TTL, 4);
    record.writeUInt16BE(4, 8);
    Buffer.from(address.split(".").map(Number)).copy(record, 10);
    parts.push(answerName, record);
  }

  return { packet: Buffer.concat(parts), unicast, addressSet };
}

module.exports = { buildMdnsReply, MDNS_PORT };
