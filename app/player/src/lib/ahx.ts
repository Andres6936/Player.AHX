//
/*

  ahx-hq.js - ES6 Module Version
	usually the codeflow is like this:

  import { AHXMaster, AHXSong, setAHXOversampling, setAHXMasterVolume } from 'ahx-hq';

	const ahxMaster = AHXMaster(); // create a new AHX Replayer; only create one
	const ahxSong = new AHXSong();
	await ahxSong.LoadSong('song.ahx'); // asynchronously load a AHX song into memory

	ahxMaster.Play(ahxSong);    // start playing

  setAHXOversampling(false);  // change oversampling anytime while playing or before playing

  setAHXMasterVolume(0...1);  // change the master volume of the player anytime while playing
                              //  or before playing, range is 0 to 1

  setAHXChannelPanning(ch, 0...1);  // change the panning for channel 0-3



	---- Changelog ----
	Modified Feb 02 2026 - convert to modern es6 module, add oversampling option, master vol (ffx)
	---------------------------
	Modified Aug 30 2020 - Additional check for Tempo (bryc)
	---------------------------
  * This fixes an edge case when F00 is used with voice data.
    Thanks to pachuco for finding it:
    https://github.com/pete-gordon/hivelytracker/issues/40#issuecomment-683404896

    Normally F00 is never used with any voice parameters, but
    a small number of known files are affected by this condition:
    Yelm - Oldskoolcrackintrosong
    Varthall - this creamy nation
    Miao - logo
    Jazz (NL) - jingles (NOTE: occurs beyond end point)
    Jazz (NL) - hawaii-balls (NOTE: occurs beyond end point)
    Mermaid - kingkong (NOTE: occurs beyond end point)
    Syphus - last tense (NOTE: occurs in unused pattern #9)
	---------------------------
	Modified Jun 21 2020 - webkitAudioContext compatibility (bryc)
	---------------------------
  * Use webkitAudioContext when needed - Supports Safari and older browsers
    ---------------------------
	Modified Oct 03 2016 - decodeURI -> decodeURIComponent (bryc)
	---------------------------
  * Reverting but fixing the case for #
    ---------------------------
	Modified Apr 25 2016 - decodeURIComponent -> decodeURI (bryc)
	---------------------------
  * decodeURIComponent will fail to open URLs with certain characters (e.g. #)
    ---------------------------
	Modified Jul 14 2015 - webkitAudioContext -> AudioContext (bryc)
	---------------------------
  * webkitAudioContext is now depreciated, so use AudioContext
  * Main Volume is no longer initialized on every subsong.
	---------------------------
	Modified Aug 07 2014 - A number of quick workarounds (bryc)
	---------------------------
  * Changed createJavaScriptNode() to createScriptProcessor(). Apparently browsers no
	longer recognize the former, causing an error and breaking the entire script.
  * In dataType.readStringAt(), an additional check was added to fix undefined being
	accessed with charCodeAt() in some AHX tunes e.g. Buzzer-Sunstone.ahx.
  * A fair amount of songs were crashing due to undefined array offsets. I wrote a function
	toSixtyTwo() to ensure a range of 0 to 62, and applied it to both instances of
	this.Voices[v].FilterPos-1. This issue seems to occur mostly with files in AHX2 format.
	A good example of this is : AceMan - Jesus Stole My Jelly Beans.ahx
  * Fixed about 10 remaining files by checking out-of-range Instrument numbers, and
    adjusting accordingly. In ProcessStep.
  * introaac.ahx caused a unique error with track positions. I added a workaround in PlayIRQ()
*/
// ahx-player.js - Complete ES6 Module Version

import type { AHXPlayer } from "./ahx-player";

// --- Global Config & Helpers ---

let useOversampling = false;
let masterVolume = 1.0;
let channelPanning = [0.5, 0.5, 0.5, 0.5];

function setAHXOversampling(enabled) {
  useOversampling = enabled;
}

function setAHXMasterVolume(amount) {
  masterVolume = Math.min(1.0, amount);
}

function setAHXChannelPanning(channel, pan) {
  if (channel >= 0 && channel < 4) {
    channelPanning[channel] = Math.max(0.0, Math.min(1.0, pan));
  }
}

// --- Helper Classes (Data Structures) ---

// Struct Factories (kept as helpers for cleaner object creation)
const createEnvelope = () => ({
  aFrames: 0,
  aVolume: 0,
  dFrames: 0,
  dVolume: 0,
  sFrames: 0,
  rFrames: 0,
  rVolume: 0,
});

const createInstrument = () => ({
  Name: "",
  Volume: 0,
  WaveLength: 0,
  Envelope: createEnvelope(),
  FilterLowerLimit: 0,
  FilterUpperLimit: 0,
  FilterSpeed: 0,
  SquareLowerLimit: 0,
  SquareUpperLimit: 0,
  SquareSpeed: 0,
  VibratoDelay: 0,
  VibratoDepth: 0,
  VibratoSpeed: 0,
  HardCutRelease: 0,
  HardCutReleaseFrames: 0,
  PList: { Speed: 0, Length: 0, Entries: [] },
});

// --- Core Classes ---

class AHXOutput {
  public Player: AHXPlayer;
  public MixingBufferL: number[];
  public MixingBufferR: number[];
  private BufferSize: number;
  private Frequency: number;
  private pos: [number, number, number, number];

  constructor(player: AHXPlayer) {
    this.Player = player;
    this.pos = [0, 0, 0, 0];
    this.MixingBufferL = [];
    this.MixingBufferR = [];
    this.BufferSize = 0;
    this.Frequency = 44100;
  }

  Init(Frequency) {
    this.Frequency = Frequency;
    this.BufferSize = Math.floor(Frequency / 50);
    this.MixingBufferL = new Array(this.BufferSize).fill(0);
    this.MixingBufferR = new Array(this.BufferSize).fill(0);
  }

  MixChunk(NrSamples, mb) {
    for (let v = 0; v < 4; v++) {
      if (this.Player.Voices[v].VoiceVolume == 0) continue;
      const freq = 3579545.25 / this.Player.Voices[v].VoicePeriod;
      const delta = Math.floor((freq * (1 << 16)) / this.Frequency);
      let samples_to_mix = NrSamples;
      let mixpos = 0;

      // Panning-Werte berechnen: Bei 0.5 sind beide 1.0 (volle Mono-Lautstärke)
      const panL = Math.min(1.0, 2.0 * (1.0 - channelPanning[v]));
      const panR = Math.min(1.0, 2.0 * channelPanning[v]);

      while (samples_to_mix) {
        if (this.pos[v] >= 0x280 << 16) this.pos[v] -= 0x280 << 16;
        const thiscount = Math.min(
          samples_to_mix,
          Math.floor(((0x280 << 16) - this.pos[v] - 1) / delta) + 1,
        );
        samples_to_mix -= thiscount;

        if (useOversampling) {
          for (let i = 0; i < thiscount; i++) {
            const offset = this.pos[v] >>> 16;
            const frac1 = this.pos[v] & 0xffff;
            const frac2 = 0x10000 - frac1;

            const s1 = this.Player.Voices[v].VoiceBuffer[offset] | 0;
            const s2 = this.Player.Voices[v].VoiceBuffer[offset + 1] | 0;

            const smp = (s1 * frac2 + s2 * frac1) >> 16;
            const mixed_vol =
              ((smp * this.Player.Voices[v].VoiceVolume) >> 6) * masterVolume;

            this.MixingBufferL[mb + mixpos] += mixed_vol * panL;
            this.MixingBufferR[mb + mixpos] += mixed_vol * panR;
            mixpos++;
            this.pos[v] += delta;
          }
        } else {
          for (let i = 0; i < thiscount; i++) {
            const mixed_vol =
              ((this.Player.Voices[v].VoiceBuffer[this.pos[v] >> 16] *
                this.Player.Voices[v].VoiceVolume) >>
                6) *
              masterVolume;

            this.MixingBufferL[mb + mixpos] += mixed_vol * panL;
            this.MixingBufferR[mb + mixpos] += mixed_vol * panR;
            mixpos++;
            this.pos[v] += delta;
          }
        }
      }
    }
    mb += NrSamples;
    return mb;
  }

  MixBuffer() {
    this.MixingBufferL.fill(0);
    this.MixingBufferR.fill(0);
    let mb = 0;
    const NrSamples = Math.floor(
      this.BufferSize / this.Player.Song.SpeedMultiplier,
    );
    for (let f = 0; f < this.Player.Song.SpeedMultiplier; f++) {
      this.Player.PlayIRQ();
      mb = this.MixChunk(NrSamples, mb);
    }
  }
}

// --- Exports ---

export {
  AHXOutput,
  setAHXMasterVolume,
  setAHXOversampling,
  setAHXChannelPanning,
};
