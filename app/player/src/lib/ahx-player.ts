import { AHXSong } from "./ahx-song";
import { AHXVoice } from "./ahx-voice";
import { AHXWaves } from "./ahx-waves";

const toSixtyTwo = (a: number) => {
  if (a < 0) return 0;
  if (a > 62) return 62;
  return a;
};

export class AHXPlayer {
  public StepWaitFrames = 0;
  public GetNewPosition = 0;
  public SongEndReached = 0;
  public TimingValue = 0;
  public PatternBreak = 0;
  public MainVolume = 0x40;
  public Playing = 0;
  public Tempo = 0;
  public PosNr = 0;
  public PosJump = 0;
  public NoteNr = 0;
  public PosJumpNote = 0;
  public Waves: AHXWaves;

  public Voices: [AHXVoice, AHXVoice, AHXVoice, AHXVoice];
  public WNRandom = 0;
  public Song = new AHXSong();
  public PlayingTime = 0;

  public totalTicks = 0;

  private VibratoTable = [
    0, 24, 49, 74, 97, 120, 141, 161, 180, 197, 212, 224, 235, 244, 250, 253,
    255, 253, 250, 244, 235, 224, 212, 197, 180, 161, 141, 120, 97, 74, 49, 24,
    0, -24, -49, -74, -97, -120, -141, -161, -180, -197, -212, -224, -235, -244,
    -250, -253, -255, -253, -250, -244, -235, -224, -212, -197, -180, -161,
    -141, -120, -97, -74, -49, -24,
  ];

  private PeriodTable = [
    0x0000, 0x0d60, 0x0ca0, 0x0be8, 0x0b40, 0x0a98, 0x0a00, 0x0970, 0x08e8,
    0x0868, 0x07f0, 0x0780, 0x0714, 0x06b0, 0x0650, 0x05f4, 0x05a0, 0x054c,
    0x0500, 0x04b8, 0x0474, 0x0434, 0x03f8, 0x03c0, 0x038a, 0x0358, 0x0328,
    0x02fa, 0x02d0, 0x02a6, 0x0280, 0x025c, 0x023a, 0x021a, 0x01fc, 0x01e0,
    0x01c5, 0x01ac, 0x0194, 0x017d, 0x0168, 0x0153, 0x0140, 0x012e, 0x011d,
    0x010d, 0x00fe, 0x00f0, 0x00e2, 0x00d6, 0x00ca, 0x00be, 0x00b4, 0x00aa,
    0x00a0, 0x0097, 0x008f, 0x0087, 0x007f, 0x0078, 0x0071,
  ];

  constructor(waves?: AHXWaves) {
    this.Waves = waves || new AHXWaves();
    this.Voices = [
      new AHXVoice(),
      new AHXVoice(),
      new AHXVoice(),
      new AHXVoice(),
    ];
  }

  public getTotalFrames() {
    return this.Song.PositionNr * this.Song.TrackLength * this.Tempo;
  }

  public getDurationSeconds() {
    const speed = this.Song.SpeedMultiplier || 1;
    return this.getTotalFrames() / (50 * speed);
  }

  InitSong(song: AHXSong) {
    this.Song = song;
  }

  InitSubsong(Nr) {
    if (Nr > this.Song.SubsongNr) return 0;

    if (Nr == 0) this.PosNr = 0;
    else this.PosNr = this.Song.Subsongs[Nr - 1];

    this.PosJump = 0;
    this.PatternBreak = 0;
    this.Playing = 1;
    this.NoteNr = this.PosJumpNote = 0;
    this.Tempo = 6;
    this.StepWaitFrames = 0;
    this.GetNewPosition = 1;
    this.SongEndReached = 0;
    this.TimingValue = this.PlayingTime = 0;

    this.Voices = [
      new AHXVoice(),
      new AHXVoice(),
      new AHXVoice(),
      new AHXVoice(),
    ];
    return 1;
  }

  PlayIRQ(args: { dryRun: boolean } = { dryRun: false }) {
    if (this.Tempo > 0 && this.StepWaitFrames <= 0) {
      if (this.GetNewPosition) {
        let NextPos =
          this.PosNr + 1 == this.Song.PositionNr ? 0 : this.PosNr + 1;
        if (this.PosNr >= this.Song.Positions.length) {
          this.PosNr = this.Song.PositionNr - 1;
        }
        if (NextPos >= this.Song.Positions.length) {
          NextPos = this.Song.PositionNr - 1;
        }
        for (let i = 0; i < 4; i++) {
          this.Voices[i].Track = this.Song.Positions[this.PosNr].Track[i];
          this.Voices[i].Transpose =
            this.Song.Positions[this.PosNr].Transpose[i];
          this.Voices[i].NextTrack = this.Song.Positions[NextPos].Track[i];
          this.Voices[i].NextTranspose =
            this.Song.Positions[NextPos].Transpose[i];
        }
        this.GetNewPosition = 0;
      }
      for (let i = 0; i < 4; i++) this.ProcessStep(i);
      this.StepWaitFrames = this.Tempo;
    }

    for (let i = 0; i < 4; i++) this.ProcessFrame(i, args);
    this.PlayingTime++;

    if (this.Tempo > 0 && --this.StepWaitFrames <= 0) {
      if (!this.PatternBreak) {
        this.NoteNr++;
        if (this.NoteNr >= this.Song.TrackLength) {
          this.PosJump = this.PosNr + 1;
          this.PosJumpNote = 0;
          this.PatternBreak = 1;
        }
      }
      if (this.PatternBreak) {
        this.PatternBreak = 0;
        this.NoteNr = this.PosJumpNote;
        this.PosJumpNote = 0;
        this.PosNr = this.PosJump;
        this.PosJump = 0;
        if (this.PosNr == this.Song.PositionNr) {
          this.SongEndReached = 1;
          this.PosNr = this.Song.Restart;
        }
        this.GetNewPosition = 1;
      }
    }

    if (args.dryRun) return;
    for (let a = 0; a < 4; a++) this.SetAudio(a);
  }

  ProcessStep(v) {
    if (!this.Voices[v].TrackOn) return;
    this.Voices[v].VolumeSlideUp = this.Voices[v].VolumeSlideDown = 0;

    let Note =
      this.Song.Tracks[this.Song.Positions[this.PosNr].Track[v]][this.NoteNr]
        .Note;
    let Instrument =
      this.Song.Tracks[this.Song.Positions[this.PosNr].Track[v]][this.NoteNr]
        .Instrument;
    let FX =
      this.Song.Tracks[this.Song.Positions[this.PosNr].Track[v]][this.NoteNr]
        .FX;
    let FXParam =
      this.Song.Tracks[this.Song.Positions[this.PosNr].Track[v]][this.NoteNr]
        .FXParam;

    switch (FX) {
      case 0x0: // Position Jump HI
        if ((FXParam & 0xf) > 0 && (FXParam & 0xf) <= 9)
          this.PosJump = FXParam & 0xf;
        break;
      case 0x5: // Volume Slide + Tone Portamento
      case 0xa: // Volume Slide
        this.Voices[v].VolumeSlideDown = FXParam & 0x0f;
        this.Voices[v].VolumeSlideUp = FXParam >> 4;
        break;
      case 0xb: // Position Jump
        this.PosJump =
          this.PosJump * 100 + (FXParam & 0x0f) + (FXParam >> 4) * 10;
        this.PatternBreak = 1;
        break;
      case 0xd: // Patternbreak
        this.PosJump = this.PosNr + 1;
        this.PosJumpNote = (FXParam & 0x0f) + (FXParam >> 4) * 10;
        if (this.PosJumpNote > this.Song.TrackLength) this.PosJumpNote = 0;
        this.PatternBreak = 1;
        break;
      case 0xe: // Enhanced commands
        switch (FXParam >> 4) {
          case 0xc: // Note Cut
            if ((FXParam & 0x0f) < this.Tempo) {
              this.Voices[v].NoteCutWait = FXParam & 0x0f;
              if (this.Voices[v].NoteCutWait) {
                this.Voices[v].NoteCutOn = 1;
                this.Voices[v].HardCutRelease = 0;
              }
            }
            break;
          case 0xd: // Note Delay
            if (this.Voices[v].NoteDelayOn) {
              this.Voices[v].NoteDelayOn = 0;
            } else {
              if ((FXParam & 0x0f) < this.Tempo) {
                this.Voices[v].NoteDelayWait = FXParam & 0x0f;
                if (this.Voices[v].NoteDelayWait) {
                  this.Voices[v].NoteDelayOn = 1;
                  return;
                }
              }
            }
            break;
        }
        break;
      case 0xf: // Speed
        this.Tempo = FXParam;
        break;
    }
    if (Instrument) {
      this.Voices[v].PerfSubVolume = 0x40;
      this.Voices[v].PeriodSlideSpeed =
        this.Voices[v].PeriodSlidePeriod =
        this.Voices[v].PeriodSlideLimit =
          0;
      this.Voices[v].ADSRVolume = 0;
      if (Instrument < this.Song.Instruments.length) {
        this.Voices[v].Instrument = this.Song.Instruments[Instrument];
      } else {
        this.Voices[v].Instrument = this.Song.Instruments[0];
      }
      this.Voices[v].calcADSR();
      this.Voices[v].WaveLength = this.Voices[v].Instrument.WaveLength;
      this.Voices[v].NoteMaxVolume = this.Voices[v].Instrument.Volume;
      this.Voices[v].VibratoCurrent = 0;
      this.Voices[v].VibratoDelay = this.Voices[v].Instrument.VibratoDelay;
      this.Voices[v].VibratoDepth = this.Voices[v].Instrument.VibratoDepth;
      this.Voices[v].VibratoSpeed = this.Voices[v].Instrument.VibratoSpeed;
      this.Voices[v].VibratoPeriod = 0;
      this.Voices[v].HardCutRelease = this.Voices[v].Instrument.HardCutRelease;
      this.Voices[v].HardCut = this.Voices[v].Instrument.HardCutReleaseFrames;
      this.Voices[v].IgnoreSquare = this.Voices[v].SquareSlidingIn = 0;
      this.Voices[v].SquareWait = this.Voices[v].SquareOn = 0;
      let SquareLower =
        this.Voices[v].Instrument.SquareLowerLimit >>
        (5 - this.Voices[v].WaveLength);
      let SquareUpper =
        this.Voices[v].Instrument.SquareUpperLimit >>
        (5 - this.Voices[v].WaveLength);
      if (SquareUpper < SquareLower) {
        const t = SquareUpper;
        SquareUpper = SquareLower;
        SquareLower = t;
      }
      this.Voices[v].SquareUpperLimit = SquareUpper;
      this.Voices[v].SquareLowerLimit = SquareLower;
      this.Voices[v].IgnoreFilter =
        this.Voices[v].FilterWait =
        this.Voices[v].FilterOn =
          0;
      this.Voices[v].FilterSlidingIn = 0;
      let d6 = this.Voices[v].Instrument.FilterSpeed;
      let d3 = this.Voices[v].Instrument.FilterLowerLimit;
      let d4 = this.Voices[v].Instrument.FilterUpperLimit;
      if (d3 & 0x80) d6 |= 0x20;
      if (d4 & 0x80) d6 |= 0x40;
      this.Voices[v].FilterSpeed = d6;
      d3 &= ~0x80;
      d4 &= ~0x80;
      if (d3 > d4) {
        const t = d3;
        d3 = d4;
        d4 = t;
      }
      this.Voices[v].FilterUpperLimit = d4;
      this.Voices[v].FilterLowerLimit = d3;
      this.Voices[v].FilterPos = 32;
      this.Voices[v].PerfWait = this.Voices[v].PerfCurrent = 0;
      this.Voices[v].PerfSpeed = this.Voices[v].Instrument.PList.Speed;
      this.Voices[v].PerfList = this.Voices[v].Instrument.PList;
    }

    this.Voices[v].PeriodSlideOn = 0;

    switch (FX) {
      case 0x4:
        break;
      case 0x9: // Set Squarewave-Offset
        this.Voices[v].SquarePos = FXParam >> (5 - this.Voices[v].WaveLength);
        this.Voices[v].PlantSquare = 1;
        this.Voices[v].IgnoreSquare = 1;
        break;
      case 0x5: // Tone Portamento + Volume Slide
      case 0x3: // Tone Portamento
        if (FXParam != 0) this.Voices[v].PeriodSlideSpeed = FXParam;
        if (Note) {
          let Neue = this.PeriodTable[Note];
          let Alte = this.PeriodTable[this.Voices[v].TrackPeriod];
          Alte -= Neue;
          Neue = Alte + this.Voices[v].PeriodSlidePeriod;
          if (Neue) this.Voices[v].PeriodSlideLimit = -Alte;
        }
        this.Voices[v].PeriodSlideOn = 1;
        this.Voices[v].PeriodSlideWithLimit = 1;
        Note = 0;
        break;
    }

    if (Note) {
      this.Voices[v].TrackPeriod = Note;
      this.Voices[v].PlantPeriod = 1;
    }

    switch (FX) {
      case 0x1: // Portamento up
        this.Voices[v].PeriodSlideSpeed = -FXParam;
        this.Voices[v].PeriodSlideOn = 1;
        this.Voices[v].PeriodSlideWithLimit = 0;
        break;
      case 0x2: // Portamento down
        this.Voices[v].PeriodSlideSpeed = FXParam;
        this.Voices[v].PeriodSlideOn = 1;
        this.Voices[v].PeriodSlideWithLimit = 0;
        break;
      case 0xc: // Volume
        if (FXParam <= 0x40) this.Voices[v].NoteMaxVolume = FXParam;
        else {
          FXParam -= 0x50;
          if (FXParam <= 0x40)
            for (let i = 0; i < 4; i++)
              this.Voices[i].TrackMasterVolume = FXParam;
          else {
            FXParam -= 0xa0 - 0x50;
            if (FXParam <= 0x40) this.Voices[v].TrackMasterVolume = FXParam;
          }
        }
        break;
      case 0xe: // Enhanced commands
        switch (FXParam >> 4) {
          case 0x1:
            this.Voices[v].PeriodSlidePeriod = -(FXParam & 0x0f);
            this.Voices[v].PlantPeriod = 1;
            break;
          case 0x2:
            this.Voices[v].PeriodSlidePeriod = FXParam & 0x0f;
            this.Voices[v].PlantPeriod = 1;
            break;
          case 0x4:
            this.Voices[v].VibratoDepth = FXParam & 0x0f;
            break;
          case 0xa:
            this.Voices[v].NoteMaxVolume += FXParam & 0x0f;
            if (this.Voices[v].NoteMaxVolume > 0x40)
              this.Voices[v].NoteMaxVolume = 0x40;
            break;
          case 0xb:
            this.Voices[v].NoteMaxVolume -= FXParam & 0x0f;
            if (this.Voices[v].NoteMaxVolume < 0)
              this.Voices[v].NoteMaxVolume = 0;
            break;
        }
        break;
    }
  }

  ProcessFrame(v, args: { dryRun: boolean } = { dryRun: false }) {
    if (!this.Voices[v].TrackOn) return;

    if (this.Voices[v].NoteDelayOn) {
      if (this.Voices[v].NoteDelayWait <= 0) this.ProcessStep(v);
      else this.Voices[v].NoteDelayWait--;
    }
    if (this.Voices[v].HardCut) {
      let NextInstrument;
      if (this.NoteNr + 1 < this.Song.TrackLength)
        NextInstrument =
          this.Song.Tracks[this.Voices[v].Track][this.NoteNr + 1].Instrument;
      else
        NextInstrument =
          this.Song.Tracks[this.Voices[v].NextTrack][0].Instrument;
      if (NextInstrument) {
        let d1 = this.Tempo - this.Voices[v].HardCut;
        if (d1 < 0) d1 = 0;
        if (!this.Voices[v].NoteCutOn) {
          this.Voices[v].NoteCutOn = 1;
          this.Voices[v].NoteCutWait = d1;
          this.Voices[v].HardCutReleaseF = -(d1 - this.Tempo);
        } else this.Voices[v].HardCut = 0;
      }
    }
    if (this.Voices[v].NoteCutOn) {
      if (this.Voices[v].NoteCutWait <= 0) {
        this.Voices[v].NoteCutOn = 0;
        if (this.Voices[v].HardCutRelease) {
          this.Voices[v].ADSR.rVolume =
            -(
              this.Voices[v].ADSRVolume -
              (this.Voices[v].Instrument.Envelope.rVolume << 8)
            ) / this.Voices[v].HardCutReleaseF;
          this.Voices[v].ADSR.rFrames = this.Voices[v].HardCutReleaseF;
          this.Voices[v].ADSR.aFrames =
            this.Voices[v].ADSR.dFrames =
            this.Voices[v].ADSR.sFrames =
              0;
        } else this.Voices[v].NoteMaxVolume = 0;
      } else this.Voices[v].NoteCutWait--;
    }
    //adsrEnvelope
    if (this.Voices[v].ADSR.aFrames) {
      this.Voices[v].ADSRVolume += this.Voices[v].ADSR.aVolume;
      if (--this.Voices[v].ADSR.aFrames <= 0)
        this.Voices[v].ADSRVolume =
          this.Voices[v].Instrument.Envelope.aVolume << 8;
    } else if (this.Voices[v].ADSR.dFrames) {
      this.Voices[v].ADSRVolume += this.Voices[v].ADSR.dVolume;
      if (--this.Voices[v].ADSR.dFrames <= 0)
        this.Voices[v].ADSRVolume =
          this.Voices[v].Instrument.Envelope.dVolume << 8;
    } else if (this.Voices[v].ADSR.sFrames) {
      this.Voices[v].ADSR.sFrames--;
    } else if (this.Voices[v].ADSR.rFrames) {
      this.Voices[v].ADSRVolume += this.Voices[v].ADSR.rVolume;
      if (--this.Voices[v].ADSR.rFrames <= 0)
        this.Voices[v].ADSRVolume =
          this.Voices[v].Instrument.Envelope.rVolume << 8;
    }

    //VolumeSlide
    this.Voices[v].NoteMaxVolume =
      this.Voices[v].NoteMaxVolume +
      this.Voices[v].VolumeSlideUp -
      this.Voices[v].VolumeSlideDown;
    if (this.Voices[v].NoteMaxVolume < 0) this.Voices[v].NoteMaxVolume = 0;
    if (this.Voices[v].NoteMaxVolume > 0x40)
      this.Voices[v].NoteMaxVolume = 0x40;

    //Portamento
    if (this.Voices[v].PeriodSlideOn) {
      if (this.Voices[v].PeriodSlideWithLimit) {
        let d0 =
          this.Voices[v].PeriodSlidePeriod - this.Voices[v].PeriodSlideLimit;
        let d2 = this.Voices[v].PeriodSlideSpeed;
        if (d0 > 0) d2 = -d2;
        if (d0) {
          let d3 = (d0 + d2) ^ d0;
          if (d3 >= 0) d0 = this.Voices[v].PeriodSlidePeriod + d2;
          else d0 = this.Voices[v].PeriodSlideLimit;
          this.Voices[v].PeriodSlidePeriod = d0;
          this.Voices[v].PlantPeriod = 1;
        }
      } else {
        this.Voices[v].PeriodSlidePeriod += this.Voices[v].PeriodSlideSpeed;
        this.Voices[v].PlantPeriod = 1;
      }
    }

    //Vibrato
    if (this.Voices[v].VibratoDepth) {
      if (this.Voices[v].VibratoDelay <= 0) {
        this.Voices[v].VibratoPeriod =
          (this.VibratoTable[this.Voices[v].VibratoCurrent] *
            this.Voices[v].VibratoDepth) >>
          7;
        this.Voices[v].PlantPeriod = 1;
        this.Voices[v].VibratoCurrent =
          (this.Voices[v].VibratoCurrent + this.Voices[v].VibratoSpeed) & 0x3f;
      } else this.Voices[v].VibratoDelay--;
    }

    //PList
    if (
      this.Voices[v].Instrument &&
      this.Voices[v].PerfCurrent < this.Voices[v].Instrument.PList.Length
    ) {
      if (--this.Voices[v].PerfWait <= 0) {
        let Cur = this.Voices[v].PerfCurrent++;
        this.Voices[v].PerfWait = this.Voices[v].PerfSpeed;
        if (this.Voices[v].PerfList.Entries[Cur].Waveform) {
          this.Voices[v].Waveform =
            this.Voices[v].PerfList.Entries[Cur].Waveform - 1;
          this.Voices[v].NewWaveform = 1;
          this.Voices[v].PeriodPerfSlideSpeed = this.Voices[
            v
          ].PeriodPerfSlidePeriod = 0;
        }
        this.Voices[v].PeriodPerfSlideOn = 0;
        for (let i = 0; i < 2; i++)
          this.PListCommandParse(
            v,
            this.Voices[v].PerfList.Entries[Cur].FX[i],
            this.Voices[v].PerfList.Entries[Cur].FXParam[i],
          );
        if (this.Voices[v].PerfList.Entries[Cur].Note) {
          this.Voices[v].InstrPeriod =
            this.Voices[v].PerfList.Entries[Cur].Note;
          this.Voices[v].PlantPeriod = 1;
          this.Voices[v].FixedNote = this.Voices[v].PerfList.Entries[Cur].Fixed;
        }
      }
    } else {
      if (this.Voices[v].PerfWait) this.Voices[v].PerfWait--;
      else this.Voices[v].PeriodPerfSlideSpeed = 0;
    }

    //PerfPortamento
    if (this.Voices[v].PeriodPerfSlideOn) {
      this.Voices[v].PeriodPerfSlidePeriod -=
        this.Voices[v].PeriodPerfSlideSpeed;
      if (this.Voices[v].PeriodPerfSlidePeriod) this.Voices[v].PlantPeriod = 1;
    }

    if (this.Voices[v].Waveform == 2 && this.Voices[v].SquareOn) {
      // 3-1 = 2
      if (--this.Voices[v].SquareWait <= 0) {
        let d1 = this.Voices[v].SquareLowerLimit;
        let d2 = this.Voices[v].SquareUpperLimit;
        let d3 = this.Voices[v].SquarePos;
        if (this.Voices[v].SquareInit) {
          this.Voices[v].SquareInit = 0;
          if (d3 <= d1) {
            this.Voices[v].SquareSlidingIn = 1;
            this.Voices[v].SquareSign = 1;
          } else if (d3 >= d2) {
            this.Voices[v].SquareSlidingIn = 1;
            this.Voices[v].SquareSign = -1;
          }
        }
        if (d1 == d3 || d2 == d3) {
          if (this.Voices[v].SquareSlidingIn) {
            this.Voices[v].SquareSlidingIn = 0;
          } else {
            this.Voices[v].SquareSign = -this.Voices[v].SquareSign;
          }
        }
        d3 += this.Voices[v].SquareSign;
        this.Voices[v].SquarePos = d3;
        this.Voices[v].PlantSquare = 1;
        this.Voices[v].SquareWait = this.Voices[v].Instrument.SquareSpeed;
      }
    }

    if (this.Voices[v].FilterOn && --this.Voices[v].FilterWait <= 0) {
      let d1 = this.Voices[v].FilterLowerLimit;
      let d2 = this.Voices[v].FilterUpperLimit;
      let d3 = this.Voices[v].FilterPos;
      if (this.Voices[v].FilterInit) {
        this.Voices[v].FilterInit = 0;
        if (d3 <= d1) {
          this.Voices[v].FilterSlidingIn = 1;
          this.Voices[v].FilterSign = 1;
        } else if (d3 >= d2) {
          this.Voices[v].FilterSlidingIn = 1;
          this.Voices[v].FilterSign = -1;
        }
      }
      let FMax =
        this.Voices[v].FilterSpeed < 3 ? 5 - this.Voices[v].FilterSpeed : 1;
      for (let i = 0; i < FMax; i++) {
        if (d1 == d3 || d2 == d3) {
          if (this.Voices[v].FilterSlidingIn) {
            this.Voices[v].FilterSlidingIn = 0;
          } else {
            this.Voices[v].FilterSign = -this.Voices[v].FilterSign;
          }
        }
        d3 += this.Voices[v].FilterSign;
      }
      this.Voices[v].FilterPos = d3;
      this.Voices[v].NewWaveform = 1;
      this.Voices[v].FilterWait = this.Voices[v].FilterSpeed - 3;
      if (this.Voices[v].FilterWait < 1) this.Voices[v].FilterWait = 1;
    }

    if (!args.dryRun) {
      if (this.Voices[v].Waveform == 2 || this.Voices[v].PlantSquare) {
        let SquarePtr =
          this.Waves.FilterSets[toSixtyTwo(this.Voices[v].FilterPos - 1)]
            .Squares;
        let SquareOfs = 0;
        let X = this.Voices[v].SquarePos << (5 - this.Voices[v].WaveLength);
        if (X > 0x20) {
          X = 0x40 - X;
          this.Voices[v].SquareReverse = 1;
        }
        if (X--) SquareOfs = X * 0x80;
        let Delta = 32 >> this.Voices[v].WaveLength;
        let AudioLen = (1 << this.Voices[v].WaveLength) * 4;
        this.Voices[v].AudioSource = [];
        for (let i = 0; i < AudioLen; i++) {
          this.Voices[v].AudioSource[i] = SquarePtr[SquareOfs];
          SquareOfs += Delta;
        }
        this.Voices[v].NewWaveform = 1;
        this.Voices[v].Waveform = 2;
        this.Voices[v].PlantSquare = 0;
      }

      if (this.Voices[v].Waveform == 3) this.Voices[v].NewWaveform = 1; // White Noise

      if (this.Voices[v].NewWaveform) {
        if (this.Voices[v].Waveform != 2) {
          let FilterSet = toSixtyTwo(this.Voices[v].FilterPos - 1);
          if (this.Voices[v].Waveform == 3) {
            let WNStart = this.WNRandom & (2 * 0x280 - 1) & ~1;
            this.Voices[v].AudioSource = this.Waves.FilterSets[
              FilterSet
            ].WhiteNoiseBig.slice(WNStart, WNStart + 0x280);
            this.WNRandom += 2239384;
            this.WNRandom =
              ((((this.WNRandom >> 8) | (this.WNRandom << 24)) + 782323) ^ 75) -
              6735;
          } else if (this.Voices[v].Waveform == 0) {
            // Triangle
            const map = [
              this.Waves.FilterSets[FilterSet].Triangle04,
              this.Waves.FilterSets[FilterSet].Triangle08,
              this.Waves.FilterSets[FilterSet].Triangle10,
              this.Waves.FilterSets[FilterSet].Triangle20,
              this.Waves.FilterSets[FilterSet].Triangle40,
              this.Waves.FilterSets[FilterSet].Triangle80,
            ];
            this.Voices[v].AudioSource = map[this.Voices[v].WaveLength]
              ? map[this.Voices[v].WaveLength].slice()
              : [];
          } else if (this.Voices[v].Waveform == 1) {
            // Sawtooth
            const map = [
              this.Waves.FilterSets[FilterSet].Sawtooth04,
              this.Waves.FilterSets[FilterSet].Sawtooth08,
              this.Waves.FilterSets[FilterSet].Sawtooth10,
              this.Waves.FilterSets[FilterSet].Sawtooth20,
              this.Waves.FilterSets[FilterSet].Sawtooth40,
              this.Waves.FilterSets[FilterSet].Sawtooth80,
            ];
            this.Voices[v].AudioSource = map[this.Voices[v].WaveLength]
              ? map[this.Voices[v].WaveLength].slice()
              : [];
          }
        }
      }
    }

    this.Voices[v].AudioPeriod = this.Voices[v].InstrPeriod;
    if (!this.Voices[v].FixedNote)
      this.Voices[v].AudioPeriod +=
        this.Voices[v].Transpose + this.Voices[v].TrackPeriod - 1;
    if (this.Voices[v].AudioPeriod > 5 * 12)
      this.Voices[v].AudioPeriod = 5 * 12;
    if (this.Voices[v].AudioPeriod < 0) this.Voices[v].AudioPeriod = 0;
    this.Voices[v].AudioPeriod = this.PeriodTable[this.Voices[v].AudioPeriod];
    if (!this.Voices[v].FixedNote)
      this.Voices[v].AudioPeriod += this.Voices[v].PeriodSlidePeriod;
    this.Voices[v].AudioPeriod +=
      this.Voices[v].PeriodPerfSlidePeriod + this.Voices[v].VibratoPeriod;
    if (this.Voices[v].AudioPeriod > 0x0d60)
      this.Voices[v].AudioPeriod = 0x0d60;
    if (this.Voices[v].AudioPeriod < 0x0071)
      this.Voices[v].AudioPeriod = 0x0071;

    this.Voices[v].AudioVolume =
      ((((((((this.Voices[v].ADSRVolume >> 8) * this.Voices[v].NoteMaxVolume) >>
        6) *
        this.Voices[v].PerfSubVolume) >>
        6) *
        this.Voices[v].TrackMasterVolume) >>
        6) *
        this.MainVolume) >>
      6;
  }

  SetAudio(v) {
    if (!this.Voices[v].TrackOn) {
      this.Voices[v].VoiceVolume = 0;
      return;
    }

    this.Voices[v].VoiceVolume = this.Voices[v].AudioVolume;
    if (this.Voices[v].PlantPeriod) {
      this.Voices[v].PlantPeriod = 0;
      this.Voices[v].VoicePeriod = this.Voices[v].AudioPeriod;
    }
    if (this.Voices[v].NewWaveform) {
      if (this.Voices[v].Waveform == 3) {
        this.Voices[v].VoiceBuffer = this.Voices[v].AudioSource.slice();
      } else {
        let WaveLoops = (1 << (5 - this.Voices[v].WaveLength)) * 5;
        let LoopLen = 4 * (1 << this.Voices[v].WaveLength);
        if (!this.Voices[v].AudioSource.length) {
          this.Voices[v].VoiceBuffer = new Array(WaveLoops * LoopLen).fill(0);
        } else {
          this.Voices[v].VoiceBuffer = [];
          for (let i = 0; i < WaveLoops; i++) {
            this.Voices[v].VoiceBuffer = this.Voices[v].VoiceBuffer.concat(
              this.Voices[v].AudioSource.slice(0, LoopLen),
            );
          }
        }
      }
      this.Voices[v].VoiceBuffer[0x280] = this.Voices[v].VoiceBuffer[0];
    }
    this.Voices[v].NewWaveform = 0;
  }

  PListCommandParse(v, FX, FXParam) {
    switch (FX) {
      case 0:
        if (this.Song.Revision > 0 && FXParam != 0) {
          if (this.Voices[v].IgnoreFilter) {
            this.Voices[v].FilterPos = this.Voices[v].IgnoreFilter;
            this.Voices[v].IgnoreFilter = 0;
          } else this.Voices[v].FilterPos = FXParam;
          this.Voices[v].NewWaveform = 1;
        }
        break;
      case 1:
        this.Voices[v].PeriodPerfSlideSpeed = FXParam;
        this.Voices[v].PeriodPerfSlideOn = 1;
        break;
      case 2:
        this.Voices[v].PeriodPerfSlideSpeed = -FXParam;
        this.Voices[v].PeriodPerfSlideOn = 1;
        break;
      case 3:
        if (!this.Voices[v].IgnoreSquare) {
          this.Voices[v].SquarePos = FXParam >> (5 - this.Voices[v].WaveLength);
        } else this.Voices[v].IgnoreSquare = 0;
        break;
      case 4:
        if (this.Song.Revision == 0 || FXParam == 0) {
          this.Voices[v].SquareInit = this.Voices[v].SquareOn ^= 1;
          this.Voices[v].SquareSign = 1;
        } else {
          if (FXParam & 0x0f) {
            this.Voices[v].SquareInit = this.Voices[v].SquareOn ^= 1;
            this.Voices[v].SquareSign = 1;
            if ((FXParam & 0x0f) == 0x0f) this.Voices[v].SquareSign = -1;
          }
          if (FXParam & 0xf0) {
            this.Voices[v].FilterInit = this.Voices[v].FilterOn ^= 1;
            this.Voices[v].FilterSign = 1;
            if ((FXParam & 0xf0) == 0xf0) this.Voices[v].FilterSign = -1;
          }
        }
        break;
      case 5:
        this.Voices[v].PerfCurrent = FXParam;
        break;
      case 6:
        if (FXParam > 0x40) {
          if ((FXParam -= 0x50) >= 0) {
            if (FXParam <= 0x40) this.Voices[v].PerfSubVolume = FXParam;
            else if ((FXParam -= 0xa0 - 0x50) >= 0)
              if (FXParam <= 0x40) this.Voices[v].TrackMasterVolume = FXParam;
          }
        } else this.Voices[v].NoteMaxVolume = FXParam;
        break;
      case 7:
        this.Voices[v].PerfSpeed = this.Voices[v].PerfWait = FXParam;
        break;
    }
  }

  public calculateTotalTicks() {
    const start = performance.now();
    const speed = this.Song.SpeedMultiplier || 1;
    const sim = new AHXPlayer(this.Waves);
    sim.InitSong(this.Song);
    sim.InitSubsong(0);
    const maxTicks = 50 * 60 * 15 * speed;
    const args = {
      dryRun: true,
    };
    while (
      sim.SongEndReached === 0 &&
      sim.Tempo > 0 &&
      sim.PlayingTime < maxTicks
    ) {
      sim.PlayIRQ(args);
    }

    this.totalTicks = sim.PlayingTime;
    const elapsed = performance.now() - start;
    console.log(
      `Simulation finished: ${this.totalTicks} ticks in ${elapsed.toFixed(3)} ms`,
    );
  }
}
