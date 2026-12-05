import AppIntents
import Foundation
import OSLog

@MainActor
enum TalkToMeLiveActivityTalkAction {
  nonisolated static let notification = Notification.Name("TalkToMeLiveActivityTalkAction")
  private static let log = Logger(subsystem: "io.github.leeo86.talktome-mobile", category: "LiveActivityTiming")
  private static var pending: [String: (CheckedContinuation<Void, Never>, Task<Void, Never>)] = [:]

  static func perform(targetActionID: String? = nil) async {
    let requestID = UUID().uuidString
    let startedAt = ProcessInfo.processInfo.systemUptime
    let action = targetActionID == nil ? "reply" : "target"
    log.notice("intent start action=\(action, privacy: .public) uptime=\(startedAt, privacy: .public)")
    await withCheckedContinuation { continuation in
      let timeout = Task {
        // The JS session might be unavailable when iOS wakes the app.
        try? await Task.sleep(nanoseconds: 1_500_000_000)
        if !Task.isCancelled {
          log.notice("intent timeout uptime=\(ProcessInfo.processInfo.systemUptime, privacy: .public)")
          finish(requestID)
        }
      }
      pending[requestID] = (continuation, timeout)
      var payload = ["requestId": requestID]
      payload["targetActionId"] = targetActionID
      NotificationCenter.default.post(name: notification, object: nil, userInfo: payload)
    }
    let elapsed = (ProcessInfo.processInfo.systemUptime - startedAt) * 1000
    log.notice("intent return elapsedMs=\(elapsed, privacy: .public)")
  }

  static func finish(_ requestID: String) {
    guard let (continuation, timeout) = pending.removeValue(forKey: requestID) else { return }
    timeout.cancel()
    continuation.resume()
  }
}

@available(iOS 17.0, *)
struct TalkToMeTargetLockIntent: AppIntent, LiveActivityIntent {
  static var title: LocalizedStringResource = "Toggle target talk"
  static var openAppWhenRun = false

  @Parameter(title: "Target action") var actionID: String

  func perform() async throws -> some IntentResult {
    await TalkToMeLiveActivityTalkAction.perform(targetActionID: actionID)
    return .result()
  }
}

@available(iOS 17.0, *)
struct TalkToMeLiveActivityReplyIntent: AppIntent, LiveActivityIntent {
  static var title: LocalizedStringResource = "Reply"
  static var openAppWhenRun = false

  func perform() async throws -> some IntentResult {
    await TalkToMeLiveActivityTalkAction.perform()
    return .result()
  }
}

@available(iOS 16.0, *)
struct TalkIntent: AppIntent {
  static var title: LocalizedStringResource = "Reply lock"
  static var description = IntentDescription(
    "Lock or stop reply — or talk to the selected destination in Talk & select."
  )
  static var openAppWhenRun = false

  func perform() async throws -> some IntentResult {
    postPresenceNotification(TalkToMePresenceStore.talkNotification)
    return .result()
  }
}

@available(iOS 16.0, *)
struct DisconnectIntent: AppIntent {
  static var title: LocalizedStringResource = "Disconnect"
  static var description = IntentDescription("Disconnect the Talktome session.")
  static var openAppWhenRun = false

  func perform() async throws -> some IntentResult {
    postPresenceNotification(TalkToMePresenceStore.disconnectNotification)
    return .result()
  }
}

@available(iOS 16.0, *)
private func postPresenceNotification(_ name: CFString) {
  CFNotificationCenterPostNotification(
    CFNotificationCenterGetDarwinNotifyCenter(),
    CFNotificationName(name),
    nil,
    nil,
    true
  )
}

@available(iOS 16.0, *)
struct TalkToMeShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: TalkIntent(),
      phrases: [
        "Talk with \(.applicationName)",
        "Toggle talk in \(.applicationName)",
        "Reply lock in \(.applicationName)",
      ],
      shortTitle: "Reply lock",
      systemImageName: "mic.fill"
    )
    AppShortcut(
      intent: DisconnectIntent(),
      phrases: [
        "Disconnect \(.applicationName)",
        "Leave \(.applicationName)",
      ],
      shortTitle: "Disconnect",
      systemImageName: "phone.down.fill"
    )
  }
}
