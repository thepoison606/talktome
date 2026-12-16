import CommonCrypto
import ExpoModulesCore
import Foundation
import Security

@_silgen_name("TalkToMeInstallExpoFetchTrust")
private func TalkToMeInstallExpoFetchTrust()

public final class TalkToMeCertTrustModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TalkToMeCertTrust")

    OnCreate {
      TalkToMeInstallExpoFetchTrust()
    }

    Function("isAvailable") {
      true
    }

    Function("setPins") { (pins: [[String: String]]) in
      TalkToMePinStore.shared().replacePins(pins)
    }

    AsyncFunction("probe") { (url: String) -> [String: String] in
      try await probeCertificate(url: url)
    }

    AsyncFunction("isSystemTrusted") { (url: String) -> Bool in
      guard let target = URL(string: url), target.scheme == "https",
            let host = target.host, let probe = try? await probeCertificate(url: url),
            let checkedHost = probe["hostname"] else { return false }
      let brackets = CharacterSet(charactersIn: "[]")
      return probe["systemTrusted"] == "true" &&
        checkedHost.trimmingCharacters(in: brackets).lowercased() == host.trimmingCharacters(in: brackets).lowercased()
    }
  }
}

private func probeCertificate(url: String) async throws -> [String: String] {
  guard let target = URL(string: url) else {
    throw Exception(name: "InvalidURL", description: "Could not parse \(url)")
  }

  let delegate = ProbeDelegate()
  let session = URLSession(configuration: .ephemeral)
  defer { session.finishTasksAndInvalidate() }

  var request = URLRequest(url: target)
  request.httpMethod = "GET"
  request.timeoutInterval = 8

  do {
    // Pass a task delegate so the server-trust challenge is not swallowed by
    // URLSession's async default handling (session-level delegate is skipped).
    _ = try await session.data(for: request, delegate: delegate)
  } catch {
    if delegate.sha256 == nil {
      throw Exception(name: "ProbeFailed", description: error.localizedDescription)
    }
  }

  guard let hostname = delegate.hostname, let sha256 = delegate.sha256 else {
    throw Exception(name: "NoCertificate", description: "The server did not present a certificate.")
  }

  var result = ["hostname": hostname, "sha256": sha256]
  if let issuer = delegate.issuer {
    result["issuer"] = issuer
  }
  if delegate.expired {
    result["expired"] = "true"
  }
  if delegate.systemTrusted {
    result["systemTrusted"] = "true"
  }
  return result
}

private final class ProbeDelegate: NSObject, URLSessionTaskDelegate {
  var hostname: String?
  var sha256: String?
  var issuer: String?
  var expired = false
  var systemTrusted = false

  func urlSession(
    _ session: URLSession,
    task: URLSessionTask,
    didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    accept(challenge, completionHandler: completionHandler)
  }

  func urlSession(
    _ session: URLSession,
    didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    accept(challenge, completionHandler: completionHandler)
  }

  private func accept(
    _ challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    if challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
       let trust = challenge.protectionSpace.serverTrust {
      hostname = challenge.protectionSpace.host
      sha256 = sha256OfTrust(trust)
      issuer = issuerOfTrust(trust)
      var error: CFError?
      systemTrusted = SecTrustEvaluateWithError(trust, &error)
      let expirationError = error.map { CFErrorGetCode($0) == Int(errSecCertificateExpired) } == true
      expired = !systemTrusted && (expirationError || hasExpiredLeaf(trust))
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    completionHandler(.performDefaultHandling, nil)
  }
}

private func hasExpiredLeaf(_ trust: SecTrust) -> Bool {
  if #available(iOS 18.0, *),
     let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
     let leaf = chain.first,
     let expiration = SecCertificateCopyNotValidAfterDate(leaf),
     CFDateGetAbsoluteTime(expiration) < CFAbsoluteTimeGetCurrent() {
    return true
  }

  return false
}

private func sha256OfTrust(_ trust: SecTrust) -> String? {
  guard let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
        let certificate = chain.first else {
    return nil
  }
  let der = SecCertificateCopyData(certificate) as Data
  var digest = [UInt8](repeating: 0, count: Int(CC_SHA256_DIGEST_LENGTH))
  der.withUnsafeBytes { buffer in
    _ = CC_SHA256(buffer.baseAddress, CC_LONG(buffer.count), &digest)
  }
  return digest.map { String(format: "%02x", $0) }.joined()
}

private func issuerOfTrust(_ trust: SecTrust) -> String? {
  guard let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
        let certificate = chain.first else {
    return nil
  }
  return SecCertificateCopySubjectSummary(certificate) as String?
}
