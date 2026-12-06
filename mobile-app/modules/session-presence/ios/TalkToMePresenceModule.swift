import AppIntents
import ExpoModulesCore
import Foundation
import UIKit
import WidgetKit

public final class TalkToMePresenceModule: Module {
  private var observer: UnsafeRawPointer?
  private var terminateObserver: NSObjectProtocol?
  private var liveActivityTalkObserver: NSObjectProtocol?
  private var targetShortcutIDs: Set<String> = []

  public func definition() -> ModuleDefinition {
    Name("TalkToMePresence")

    Events("onTalkShortcut", "onDisconnectShortcut", "onAppTerminating", "onTargetShortcut", "onLiveActivityTalkAction")

    OnCreate {
      self.observeShortcuts()
      self.observeWillTerminate()
      self.liveActivityTalkObserver = NotificationCenter.default.addObserver(
        forName: TalkToMeLiveActivityTalkAction.notification,
        object: nil,
        queue: .main
      ) { [weak self] notification in
        guard let payload = notification.userInfo as? [String: String] else { return }
        self?.sendEvent("onLiveActivityTalkAction", payload)
      }
      // Drop leftovers from the previous process (a swipe-killed suspended app
      // gets no willTerminate). Nothing here blocks; the Live Activity
      // controller orders this end before any request JS makes for the
      // restored session.
      TalkToMeSessionShutdown.clearLockScreenSurfaces()
    }

    OnDestroy {
      self.removeShortcutObservers()
      self.removeTerminateObserver()
      if let observer = self.liveActivityTalkObserver {
        NotificationCenter.default.removeObserver(observer)
        self.liveActivityTalkObserver = nil
      }
    }

    Function("isAvailable") {
      true
    }

    AsyncFunction("finishLiveActivityTalkAction") { (requestID: String, promise: Promise) in
      Task { @MainActor in
        TalkToMeLiveActivityTalkAction.finish(requestID)
        promise.resolve(nil)
      }
    }

    AsyncFunction("update") { (snapshot: [String: Any], promise: Promise) in
      let connected = snapshot["connected"] as? Bool ?? false
      let rows = connected ? snapshot["targetActions"] as? [[String: Any]] ?? [] : []
      let actions = rows.prefix(2).compactMap { row -> TalkToMeTargetAction? in
        guard let id = row["id"] as? String, let label = row["label"] as? String else { return nil }
        return TalkToMeTargetAction(id: id, label: label, locked: row["locked"] as? Bool ?? false,
          enabled: row["enabled"] as? Bool ?? false, talking: row["talking"] as? Bool,
          receiving: row["receiving"] as? Bool)
      }
      self.observeTargetShortcuts(Set(actions.map(\.id)))
      let state = TalkToMePresenceState(
        connected: connected,
        title: snapshot["title"] as? String ?? "talktome",
        detail: snapshot["detail"] as? String ?? "",
        audioActive: snapshot["audioActive"] as? Bool ?? false,
        talking: snapshot["talking"] as? Bool ?? false,
        listening: snapshot["listening"] as? Bool ?? false,
        targetActions: actions,
        leftHanded: snapshot["leftHanded"] as? Bool,
        replyReceiving: snapshot["replyReceiving"] as? Bool
      )
      let confirm = snapshot["confirmLiveActivity"] as? Bool == true
      let update = if #available(iOS 16.2, *) {
        TalkToMeLiveActivityController().update(state: state, confirm: confirm)
      } else {
        nil as Task<Void, Never>?
      }
      TalkToMePresenceStore.write(state)
      if #available(iOS 14.0, *) {
        WidgetCenter.shared.reloadAllTimelines()
      }
      if confirm, let update {
        Task {
          await update.value
          promise.resolve(true)
        }
      } else {
        promise.resolve(true)
      }
    }.runOnQueue(.main)
  }

  private func observeTargetShortcuts(_ ids: Set<String>) {
    guard let observer, ids != targetShortcutIDs else { return }
    let center = CFNotificationCenterGetDarwinNotifyCenter()
    let prefix = TalkToMePresenceStore.targetNotificationPrefix
    for id in targetShortcutIDs.subtracting(ids) {
      CFNotificationCenterRemoveObserver(center, observer, CFNotificationName((prefix + id) as CFString), nil)
    }
    for id in ids.subtracting(targetShortcutIDs) {
      CFNotificationCenterAddObserver(center, observer, { _, observer, name, _, _ in
        guard let name else { return }
        let id = String((name.rawValue as String).dropFirst(TalkToMePresenceStore.targetNotificationPrefix.count))
        TalkToMePresenceModule.emit(observer, event: "onTargetShortcut", payload: ["id": id])
      }, (prefix + id) as CFString, nil, .deliverImmediately)
    }
    targetShortcutIDs = ids
  }

  private func observeShortcuts() {
    let observer = UnsafeRawPointer(Unmanaged.passUnretained(self).toOpaque())
    self.observer = observer
    let center = CFNotificationCenterGetDarwinNotifyCenter()
    CFNotificationCenterAddObserver(
      center,
      observer,
      { _, observer, _, _, _ in
        TalkToMePresenceModule.emit(observer, event: "onTalkShortcut")
      },
      TalkToMePresenceStore.talkNotification,
      nil,
      .deliverImmediately
    )
    CFNotificationCenterAddObserver(
      center,
      observer,
      { _, observer, _, _, _ in
        TalkToMePresenceModule.emit(observer, event: "onDisconnectShortcut")
      },
      TalkToMePresenceStore.disconnectNotification,
      nil,
      .deliverImmediately
    )
  }

  private func removeShortcutObservers() {
    guard let observer else {
      return
    }
    CFNotificationCenterRemoveObserver(
      CFNotificationCenterGetDarwinNotifyCenter(),
      observer,
      nil,
      nil
    )
    self.observer = nil
  }

  private func observeWillTerminate() {
    terminateObserver = NotificationCenter.default.addObserver(
      forName: UIApplication.willTerminateNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      TalkToMeSessionShutdown.runForImminentTermination(beforeWait: {
        self?.sendEvent("onAppTerminating", [:])
      })
    }
  }

  private func removeTerminateObserver() {
    if let terminateObserver {
      NotificationCenter.default.removeObserver(terminateObserver)
      self.terminateObserver = nil
    }
  }

  private static func emit(_ observer: UnsafeRawPointer?, event: String, payload: [String: Any] = [:]) {
    guard let observer else {
      return
    }
    let module = Unmanaged<TalkToMePresenceModule>.fromOpaque(observer).takeUnretainedValue()
    DispatchQueue.main.async {
      module.sendEvent(event, payload)
    }
  }
}
