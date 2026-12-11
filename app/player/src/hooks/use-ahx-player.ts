import React from "react";

import type { AHXSong } from "#/lib/ahx-song";
import type { AudioPlayerController } from "./use-audio-player";
import { AHXMaster } from "#/lib/ahx-controller";
import { createFrameEmitter } from "#/lib/frame-source";
import { subscribeFrame } from "#/lib/frame-loop";

export const useAhxPlayer = (song: AHXSong | null): AudioPlayerController => {
  const [master] = React.useState(() => new AHXMaster());
  const [version, setVersion] = React.useState(0);

  const time = React.useMemo(() => createFrameEmitter<number>(), []);

  React.useEffect(
    function updatePlayerSeekAndPlayerTime() {
      if (master.playing) {
        return subscribeFrame(() => time.emit(master.currentTime));
      }
    },
    [master, master.playing, time],
  );

  React.useEffect(
    function updatePlayerSeekWhenPaused() {
      if (!master.playing) {
        time.emit(master.currentTime);
      }
    },
    [master, time, version],
  );

  React.useEffect(
    function listenerChangesMaster() {
      const unsubscribe = master.subscribe(() => {
        setVersion((v) => v + 1);
      });

      return () => unsubscribe();
    },
    [master],
  );

  React.useEffect(
    function setSongWhenExist() {
      if (song) {
        master.setSong(song);

        return () => {
          master.pause();
        };
      }
    },
    [song],
  );

  React.useEffect(
    function updateCurrentTime() {
      if (master.playing) {
        const intervalId = setInterval(() => setVersion((v) => v + 1), 250);

        return () => clearInterval(intervalId);
      }
    },
    [master, master.playing],
  );

  return React.useMemo(
    () => ({
      buffered: master.buffered,
      currentTime: master.currentTime,
      duration: master.duration,
      element: master.element,
      error: master.error,
      loop: master.loop,
      muted: master.muted,
      pause: master.pause.bind(master),
      play: master.play.bind(master),
      playbackRate: master.playbackRate,
      playing: master.playing,
      seek: master.seek.bind(master),
      setLoop: master.setLoop.bind(master),
      setMuted: master.setMuted.bind(master),
      setPlaybackRate: master.setPlaybackRate.bind(master),
      setVolume: master.setVolume.bind(master),
      status: master.status,
      toggle: master.toggle.bind(master),
      volume: master.volume,
      time,
    }),
    [master, time, version],
  );
};
