import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

struct TalkToMePresenceAttributes: ActivityAttributes {
  public static var activityIdentifier: String { "TalkToMePresence" }

  public struct ContentState: Codable, Hashable {
    var connected: Bool
    var title: String
    var detail: String
    var audioActive: Bool
    var talking: Bool
    var listening: Bool
    var targetActions: [TalkToMeTargetAction]? = nil
    var leftHanded: Bool? = nil
    var replyReceiving: Bool? = nil
  }

  var name: String
}

@available(iOS 16.1, *)
struct TalkToMeLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: TalkToMePresenceAttributes.self) { context in
      // Paint ActivityKit state as-is. A TimelineView liveness overlay was
      // rewriting this to "Not connected" on the lock screen while the app
      // was still alive (file protection / probe false-dead). Swipe-kill
      // dismisses the island from the app process via Activity.end(.immediate).
      TalkToMeLockScreenView(state: context.state)
        .padding((context.state.targetActions?.isEmpty ?? true) ? 16 : 12)
        .activityBackgroundTint(Color.black.opacity(0.82))
        .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          TalkToMeMark(size: 46, filled: true)
        }
        DynamicIslandExpandedRegion(.center) {
          TalkToMePresenceStatus(state: context.state)
        }
        DynamicIslandExpandedRegion(.trailing) {
          AudioAnalyzer(talking: context.state.talking, listening: context.state.listening)
        }
        DynamicIslandExpandedRegion(.bottom) {
          if context.state.connected, #available(iOS 17.0, *) {
            TalkToMeLiveActivityActions(state: context.state)
          }
        }
      } compactLeading: {
        TalkToMeMark(size: 22)
      } compactTrailing: {
        AudioAnalyzer(talking: context.state.talking, listening: context.state.listening, compact: true)
      } minimal: {
        if context.state.talking || context.state.listening {
          AudioAnalyzer(talking: context.state.talking, listening: context.state.listening, compact: true)
            .transition(.identity)
        } else {
          TalkToMeMark(size: 18)
            .transition(.identity)
        }
      }
    }
  }
}

struct TalkToMeLockScreenView: View {
  let state: TalkToMePresenceAttributes.ContentState
  private var hasTargets: Bool { state.targetActions?.isEmpty == false }

  var body: some View {
    VStack(alignment: .leading, spacing: hasTargets ? 6 : 10) {
      HStack(spacing: 12) {
        TalkToMeMark(size: hasTargets ? 44 : 50, filled: true)
        TalkToMePresenceStatus(state: state)
        Spacer()
        AudioAnalyzer(talking: state.talking, listening: state.listening)
      }
      if state.connected, #available(iOS 17.0, *) {
        TalkToMeLiveActivityActions(state: state)
      }
    }
  }
}

@available(iOS 17.0, *)
private struct TalkToMeLiveActivityActions: View {
  let state: TalkToMePresenceAttributes.ContentState

  private var replyTitle: String {
    let detail = state.detail
    return detail.hasPrefix("Reply: ") || detail.hasPrefix("Talk: ") ? detail : "Reply"
  }

  var body: some View {
    TalkToMeSessionActions(talking: state.talking, targets: state.targetActions ?? [],
      liveActivity: true, leftHanded: state.leftHanded == true,
      liveActivityReplyTitle: replyTitle, replyReceiving: state.replyReceiving == true)
  }
}

private struct TalkToMePresenceStatus: View {
  let state: TalkToMePresenceAttributes.ContentState
  private var hasTargets: Bool { state.targetActions?.isEmpty == false }
  private var showsDetail: Bool {
    if #available(iOS 17.0, *), state.connected { return false }
    return true
  }

  var body: some View {
    let title = state.title.hasPrefix("Locked · ")
      ? "Talking · " + state.title.dropFirst("Locked · ".count) : state.title
    let lines = hasTargets ? [title] : title.split(separator: ",").map {
      $0.trimmingCharacters(in: .whitespaces)
    }.filter { !$0.isEmpty }
    VStack(alignment: .leading, spacing: 2) {
      // Keep each display row's identity when its text changes.
      ForEach(lines.indices, id: \.self) { index in
        let line = lines[index]
        Text(line)
          .font(.title3.weight(.semibold))
          .foregroundStyle(line.hasPrefix("Talking ·") ? liveActivityTalkTint : .white)
          .lineLimit(hasTargets ? 1 : nil)
          .minimumScaleFactor(0.8)
          .contentTransition(.identity)
          .transition(.identity)
      }
      if showsDetail {
        Text(state.detail)
          .font(.subheadline)
          .foregroundStyle(.secondary)
          .lineLimit(hasTargets ? 1 : nil)
          .minimumScaleFactor(0.8)
          .contentTransition(.identity)
      }
    }
    .animation(nil, value: title)
    .animation(nil, value: state.detail)
  }
}

struct TalkToMeMark: View {
  var size: CGFloat = 24
  var filled = false

  var body: some View {
    let radius = size * 0.24
    ZStack {
      if filled {
        RoundedRectangle(cornerRadius: radius, style: .continuous)
          .fill(Color.black)
      }
      Image("TalkToMeMarkGlyph")
        .renderingMode(.original)
        .resizable()
        .interpolation(.high)
        .scaledToFit()
        .padding(size * 0.04)
    }
    .frame(width: size, height: size)
    .accessibilityHidden(true)
  }
}

let listeningGreen = Color(red: 117 / 255, green: 242 / 255, blue: 184 / 255)

struct AudioAnalyzer: View {
  var talking = false
  var listening = false
  var compact = false

  var body: some View {
    let active = talking || listening
    TimelineView(.periodic(from: .now, by: active ? 0.12 : 3600)) { context in
      let t = context.date.timeIntervalSinceReferenceDate
      HStack(alignment: .center, spacing: compact ? 2 : 3) {
        ForEach(0..<5, id: \.self) { index in
          Capsule()
            .fill(barColor(index: index, active: active))
            .frame(width: compact ? 3 : 4, height: active ? barHeight(t: t, index: index) : (compact ? 6 : 8))
        }
      }
      .frame(height: compact ? 18 : 28)
    }
    .animation(nil, value: talking)
    .animation(nil, value: listening)
  }

  private func barColor(index: Int, active: Bool) -> Color {
    if !active {
      return Color.white.opacity(0.22)
    }
    if talking && listening {
      return index < 3 ? listeningGreen : liveActivityTalkTint
    }
    if talking {
      return liveActivityTalkTint
    }
    return listeningGreen
  }

  private func barHeight(t: Double, index: Int) -> CGFloat {
    let minH: CGFloat = compact ? 5 : 7
    let maxH: CGFloat = compact ? 16 : 26
    let phase = t * (2.35 + Double(index) * 0.52) + Double(index) * 0.85
    let n = (sin(phase) + 1) / 2
    return minH + CGFloat(n) * (maxH - minH)
  }
}
