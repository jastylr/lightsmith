import { connectLive, disconnectLive, useLive } from "./qlcLive";
import { useEffect } from "react";
import { Icon } from "./icons";
import { atLeast, useLevel } from "./level";

/**
 * Aiming on the real rig: connect to QLC+ (running with its web access on), and moving a head's
 * pan or tilt here moves the real head, beam on, until you stop. A Full view mode tool: in Simple it's
 * hidden, and switching to Simple while live hands the heads back to QLC+.
 */
export function LiveAimBar() {
  const live = useLive();
  const { level } = useLevel();
  const full = atLeast(level, "full");
  useEffect(() => {
    if (!full && live === "on") disconnectLive();
  }, [full, live]);
  if (!full) return null;
  return (
    <div className={`live-aim ${live}`}>
      {live === "on" ? (
        <>
          <span className="live-dot" aria-hidden="true" />
          <span className="live-text">
            <strong>Live on the rig.</strong> Moving pan or tilt moves the real head, its beam on.
          </span>
          <button type="button" className="ghost small" onClick={disconnectLive} title="Hand the heads back to QLC+">
            Stop
          </button>
        </>
      ) : (
        <>
          <button type="button" className="ghost small" onClick={() => connectLive()} disabled={live === "connecting"} title="Connect to QLC+ on this computer, to aim the real heads as you set them">
            <Icon name="focus" size={14} /> {live === "connecting" ? "Connecting…" : "Aim on the rig"}
          </button>
          <span className="live-text">
            {live === "failed"
              ? "Couldn't reach QLC+. It needs to be running on this computer with web access on: open your show with the Open … in QLC+ file from your show folder (it turns web access on), or start QLC+ with -w. Your browser may ask to allow the connection."
              : "With QLC+ running your show (and web access on), see each change on the real head as you make it."}
          </span>
        </>
      )}
    </div>
  );
}
