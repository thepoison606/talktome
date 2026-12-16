// Per-host SHA-256 pin for a self-signed server. Expo SDK 56 fetch uses
// ExpoFetchModule (not RCTHTTPRequestHandler). The native module pins that
// stack plus RN XHR. JS never sets a global rejectUnauthorized=false.
// Remembered pins are in SecureStore (see tlsPins.ts).

import { isSha256Fingerprint } from './fingerprint';
import { loadTlsPins, pinForHost, saveTlsPins, upsertTlsPin, type TlsPin } from './tlsPins';

export type CertificateProbe = {
  hostname: string;
  sha256: string;
  issuer?: string;
  expired?: boolean;
};

type NativeCertTrust = {
  isAvailable?: () => boolean;
  probe?: (url: string) => Promise<Omit<CertificateProbe, 'expired'> & { expired?: string }>;
  isSystemTrusted?: (url: string) => Promise<boolean>;
  setPins?: (pins: TlsPin[]) => void;
};

let cachedPins: TlsPin[] = [];
let pendingPinChange: Promise<unknown> = Promise.resolve();

function updatePins<T>(change: () => Promise<T>): Promise<T> {
  const result = pendingPinChange.then(change);
  pendingPinChange = result.catch(() => {});
  return result;
}

export async function hydrateTlsPins(): Promise<TlsPin[]> {
  return updatePins(async () => {
    cachedPins = await loadTlsPins();
    await applyPinsToNative(cachedPins);
    return cachedPins;
  });
}

export async function rememberTlsPin(pin: TlsPin): Promise<TlsPin[]> {
  return updatePins(async () => {
    await persistPins(upsertTlsPin(cachedPins, pin));
    return cachedPins;
  });
}

export async function forgetTlsPinIfSystemTrusted(url: URL, pin: TlsPin, signal?: AbortSignal): Promise<boolean> {
  if (url.protocol !== 'https:' || !sameTlsHostname(url.hostname, pin.hostname) || signal?.aborted) return false;
  const native = await loadNativeCertTrust();
  const trusted = await native?.isSystemTrusted?.(url.origin).catch(() => false);
  if (trusted !== true) return false;

  return updatePins(async () => {
    // Keep an exception the user changed while the independent TLS check ran.
    if (signal?.aborted || storedPinForHost(pin.hostname) !== pin) return false;
    await persistPins(cachedPins.filter((item) => item.hostname.toLowerCase() !== pin.hostname.toLowerCase()));
    return true;
  });
}

export function storedPinForHost(hostname: string): TlsPin | undefined {
  return pinForHost(cachedPins, hostname);
}

export function sameTlsHostname(first: string, second: string): boolean {
  const normalize = (hostname: string) => hostname.toLowerCase().replace(/^\[([^\]]+)\]$/, '$1');
  return normalize(first) === normalize(second);
}

export async function probeServerCertificate(url: string): Promise<CertificateProbe | null> {
  const native = await loadNativeCertTrust();
  if (!native?.probe) {
    return null;
  }
  try {
    const probe = await native.probe(url);
    if (!probe?.hostname || !isSha256Fingerprint(probe.sha256)) {
      return null;
    }
    return {
      hostname: probe.hostname,
      sha256: probe.sha256,
      issuer: probe.issuer,
      ...(probe.expired === 'true' ? { expired: true } : {}),
    };
  } catch {
    return null;
  }
}

async function applyPinsToNative(pins: TlsPin[]): Promise<void> {
  const native = await loadNativeCertTrust();
  native?.setPins?.(pins);
}

async function persistPins(pins: TlsPin[]): Promise<void> {
  await saveTlsPins(pins);
  cachedPins = pins;
  await applyPinsToNative(pins);
}

async function loadNativeCertTrust(): Promise<NativeCertTrust | null> {
  try {
    const { requireNativeModule } = await import('expo-modules-core');
    const native = requireNativeModule('TalkToMeCertTrust') as NativeCertTrust;
    if (native?.isAvailable?.() === false) {
      return null;
    }
    return native;
  } catch {
    return null;
  }
}
