const { isIPv4 } = require("node:net");

const MDNS_PORT = 5353;
const RECORD_TTL = 120;
const CLASS_IN = 0x0001;
const TYPE_A = 0x0001;
const TYPE_AAAA = 0x001c;
const TYPE_NSEC = 0x002f;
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
  let wantsA = false;
  let wantsAAAA = false;
  let multicastRequested = false;
  for (let i = 0; i < questionCount; i += 1) {
    const question = decodeDnsName(message, offset);
    if (!question || question.nextOffset + 4 > message.length) {
      return null;
    }

    const type = message.readUInt16BE(question.nextOffset);
    const qclass = message.readUInt16BE(question.nextOffset + 2);
    offset = question.nextOffset + 4;
    if (question.name.toLowerCase() !== hostname) continue;
    if (type === TYPE_A || type === TYPE_ANY) {
      wantsA = true;
    } else if (type === TYPE_AAAA) {
      wantsAAAA = true;
    } else {
      continue;
    }
    multicastRequested ||= (qclass & UNICAST_BIT) === 0;
  }
  if (!wantsA && !wantsAAAA) {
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
  header.writeUInt16BE((wantsA ? addresses.length : 0) + (wantsAAAA ? 1 : 0), 6);

  const parts = [header];
  if (legacy) {
    header.writeUInt16BE(message.readUInt16BE(0), 0);
    header.writeUInt16BE(questionCount, 4);
    parts.push(message.subarray(12, offset));
  }

  const answerName = encodeDnsName(hostname);
  const recordClass = legacy ? CLASS_IN : (CLASS_IN | UNICAST_BIT);
  const ttl = legacy ? 10 : RECORD_TTL;
  if (wantsA) {
    for (const address of addresses) {
      const record = Buffer.alloc(14);
      record.writeUInt16BE(TYPE_A, 0);
      record.writeUInt16BE(recordClass, 2);
      record.writeUInt32BE(ttl, 4);
      record.writeUInt16BE(4, 8);
      Buffer.from(address.split(".").map(Number)).copy(record, 10);
      parts.push(answerName, record);
    }
  }
  if (wantsAAAA) {
    // RFC 6762 section 6.1: assert that this host has no IPv6 address so that
    // resolvers which honour NSEC (Avahi, Apple) stop waiting for AAAA. The
    // Windows resolver ignores NSEC and still times out (see README).
    parts.push(answerName, buildNsecRecord(answerName, recordClass, ttl));
  }

  // Only A answers refresh peer caches of the advertised addresses.
  return { packet: Buffer.concat(parts), unicast, addressSet: wantsA ? addressSet : null };
}

function buildNsecRecord(name, recordClass, ttl) {
  // Next Domain Name is the host itself; the type bitmap (window 0, one byte)
  // lists only A (type 1 = bit 1 of the first byte).
  const rdata = Buffer.concat([name, Buffer.from([0x00, 0x01, 0x40])]);
  const record = Buffer.alloc(10);
  record.writeUInt16BE(TYPE_NSEC, 0);
  record.writeUInt16BE(recordClass, 2);
  record.writeUInt32BE(ttl, 4);
  record.writeUInt16BE(rdata.length, 8);
  return Buffer.concat([record, rdata]);
}

module.exports = { buildMdnsReply, MDNS_PORT };
