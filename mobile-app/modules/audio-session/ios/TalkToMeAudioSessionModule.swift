import ExpoModulesCore

public final class TalkToMeAudioSessionModule: Module {
  private let controller = TalkToMeAudioSessionController()

  public func definition() -> ModuleDefinition {
    Name("TalkToMeAudioSession")

    Events("onAudioRouteChange", "onHeadsetMuteChange")

    OnCreate {
      self.controller.onRouteChange = { [weak self] in
        guard let self else { return }
        self.sendEvent("onAudioRouteChange", self.controller.routeSnapshot())
      }
      self.controller.onHeadsetMuteChange = { [weak self] muted in
        self?.sendEvent("onHeadsetMuteChange", ["muted": muted])
      }
    }

    AsyncFunction("syncHeadsetMute") { (enabled: Bool, muted: Bool) in
      self.controller.syncHeadsetMute(enabled: enabled, muted: muted)
    }.runOnQueue(.main)

    Function("isAvailable") {
      true
    }

    Function("hasSystemRoutePicker") {
      true
    }

    View(TalkToMeAudioRoutePickerView.self) {}

    Function("profile") {
      self.controller.profile()
    }

    AsyncFunction("activateForMonitoring") {
      try self.controller.activateForMonitoring()
      return true
    }.runOnQueue(.main)

    AsyncFunction("activateForIntercom") {
      try self.controller.activateForIntercom()
      return true
    }.runOnQueue(.main)

    AsyncFunction("reactivateForOutgoingTalkCapture") {
      try self.controller.reactivateForOutgoingTalkCapture()
      return true
    }.runOnQueue(.main)

    AsyncFunction("startBackgroundKeepalive") {
      try self.controller.startBackgroundKeepalive()
      return true
    }.runOnQueue(.main)

    AsyncFunction("stopBackgroundKeepalive") {
      self.controller.stopBackgroundKeepalive()
      return true
    }.runOnQueue(.main)

    AsyncFunction("deactivate") {
      self.controller.deactivate()
      return true
    }.runOnQueue(.main)

    AsyncFunction("setWebRTCAudioEnabled") { (enabled: Bool) in
      self.controller.setWebRTCAudioEnabled(enabled)
      return true
    }.runOnQueue(.main)

    AsyncFunction("updateNowPlaying") { (title: String, detail: String, active: Bool) in
      self.controller.updateNowPlaying(title: title, detail: detail, active: active)
      return true
    }

    AsyncFunction("playConnectionCue") { (name: String) in
      self.controller.playConnectionCue(name)
    }

    AsyncFunction("playWatchReadyCue") {
      self.controller.playWatchReadyCue()
    }

    Function("audioRoutes") {
      self.controller.routeSnapshot()["routes"]
    }

    Function("currentAudioRoute") {
      self.controller.routeSnapshot()
    }

    AsyncFunction("selectAudioRoute") { (id: String) in
      try self.controller.selectRoute(id)
      return self.controller.routeSnapshot()
    }
  }
}
