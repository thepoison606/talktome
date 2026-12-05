import AppIntents
import SwiftUI
import WidgetKit

struct TalkToMeTargetAction: Codable, Hashable {
  var id: String
  var label: String
  var locked: Bool
  var enabled: Bool
  var talking: Bool? = nil
  var receiving: Bool? = nil
}

// Matches the active reply border in the app, with enough contrast for text.
let liveActivityTalkTint = Color(red: 158 / 255, green: 112 / 255, blue: 230 / 255)

@available(iOS 17.0, *)
struct TalkToMeSessionActions: View {
  var talking: Bool
  var compact = false
  var targets: [TalkToMeTargetAction] = []
  var liveActivity = false
  var leftHanded = false
  var liveActivityReplyTitle = "Reply"
  var replyReceiving = false

  var body: some View {
    if liveActivity {
      VStack(spacing: 4) {
        row(disconnectButton, replyButton)
        if targets.count == 2 {
          row(targetButton(targets[0]), targetButton(targets[1]))
        } else if let target = targets.first {
          targetButton(target)
        }
      }
    } else {
      HStack(spacing: compact ? 8 : 10) {
        replyButton
        disconnectButton
      }
    }
  }

  private func row<First: View, Second: View>(_ first: First, _ second: Second) -> some View {
    HStack(spacing: 10) {
      if leftHanded {
        second
        first
      } else {
        first
        second
      }
    }
  }

  private var replyButton: some View {
    let activeTint = liveActivity ? liveActivityTalkTint : Color(red: 0.46, green: 0.95, blue: 0.72)
    let tint = talking ? activeTint : (replyReceiving ? listeningGreen : .primary)
    let title = liveActivity ? liveActivityReplyTitle : (talking ? "Stop reply" : "Reply lock")
    return Group {
      if liveActivity {
        Button(intent: TalkToMeLiveActivityReplyIntent()) {
          actionLabel(title, systemImage: "mic", compact: compact)
            .contentTransition(.identity)
        }
        .animation(nil, value: title)
      } else {
        Button(intent: TalkToMeReplyLockIntent()) {
          actionLabel(title, systemImage: talking ? "mic.fill" : "mic", compact: compact)
        }
      }
    }
    .tint(tint)
    .animation(nil, value: talking)
    .animation(nil, value: replyReceiving)
    .accessibilityLabel(talking ? "Stop talking" : title)
  }

  private var disconnectButton: some View {
    Button(intent: TalkToMeDisconnectIntent()) {
      actionLabel("Disconnect", systemImage: "phone.down.fill", compact: compact)
    }
    .tint(Color(red: 1, green: 0.42, blue: 0.38))
  }

  private func targetButton(_ target: TalkToMeTargetAction) -> some View {
    let active = target.talking ?? target.locked
    let tint: Color = active ? liveActivityTalkTint : (target.receiving == true ? listeningGreen : .primary)
    return Button(intent: TalkToMeTargetLockIntent(actionID: target.id)) {
      actionLabel(target.label, systemImage: "mic", compact: false)
    }
    .disabled(!target.enabled)
    .tint(tint)
    .animation(nil, value: active)
    .animation(nil, value: target.receiving)
    .accessibilityLabel(target.locked ? "Stop talking to \(target.label)" : "Talk to \(target.label)")
  }

  @ViewBuilder
  private func actionLabel(_ title: String, systemImage: String, compact: Bool) -> some View {
    if compact {
      Image(systemName: systemImage)
        .font(.system(size: 15, weight: .semibold))
        .frame(maxWidth: .infinity, minHeight: 28)
    } else {
      Label(title, systemImage: systemImage)
        .font(.subheadline.weight(.semibold))
        .lineLimit(1)
        .minimumScaleFactor(0.75)
        .frame(maxWidth: .infinity, minHeight: 32)
        .labelStyle(.titleAndIcon)
        .contentTransition(.identity)
    }
  }
}

@available(iOS 18.0, *)
struct TalkToMeReplyControl: ControlWidget {
  static let kind = "io.github.leeo86.talktome-mobile.control.reply"

  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: Self.kind) {
      ControlWidgetButton(action: TalkToMeReplyLockIntent()) {
        Label("Reply lock", systemImage: "mic.fill")
      }
    }
    .displayName("Reply lock")
    .description("Lock reply, or stop a locked reply.")
  }
}

@available(iOS 18.0, *)
struct TalkToMeDisconnectControl: ControlWidget {
  static let kind = "io.github.leeo86.talktome-mobile.control.disconnect"

  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: Self.kind) {
      ControlWidgetButton(action: TalkToMeDisconnectIntent()) {
        Label("Disconnect", systemImage: "phone.down.fill")
      }
    }
    .displayName("Disconnect")
    .description("Disconnect the Talktome session.")
  }
}
