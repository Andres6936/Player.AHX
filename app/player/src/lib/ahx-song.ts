import { AHXStream } from "./ahx-stream";

type PositionType = {
  Track: number[];
  Transpose: number[];
};

type TrackType = {
  Note: number;
  Instrument: number;
  FX: number;
  FXParam: number;
};

type EntryType = {
  Note: number;
  Fixed: number;
  Waveform: number;
  FX: [number, number];
  FXParam: [number, number];
};

type InstrumentType = {
  Name: string;
  Volume: number;
  WaveLength: number;
  Envelope: {
    aFrames: number;
    aVolume: number;
    dFrames: number;
    dVolume: number;
    sFrames: number;
    rFrames: number;
    rVolume: number;
  };
  FilterLowerLimit: number;
  FilterUpperLimit: number;
  FilterSpeed: number;
  SquareLowerLimit: number;
  SquareUpperLimit: number;
  SquareSpeed: number;
  VibratoDelay: number;
  VibratoDepth: number;
  VibratoSpeed: number;
  HardCutRelease: number;
  HardCutReleaseFrames: number;
  PList: {
    Speed: number;
    Length: number;
    Entries: EntryType[];
  };
};

export class AHXSong {
  public Name = "";
  public Restart = 0;
  public PositionNr = 0;
  public TrackLength = 0;
  public TrackNr = 0;
  public InstrumentNr = 0;
  public SubsongNr = 0;
  public Revision = 0;
  public SpeedMultiplier = 0;
  public Positions: PositionType[] = [];
  public Tracks: TrackType[][] = [];
  public Instruments: InstrumentType[] = [];
  public Subsongs: number[] = [];

  constructor() {}

  async LoadSong(url: string | URL | Request) {
    try {
      const response = await fetch(url);
      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const stream = new AHXStream(bytes);
      this.InitSong(stream);
    } catch (err) {
      console.error("AHX Load Error:", err);
      throw err;
    }
  }

  async LoadSongFromBuffer(buffer: ArrayBuffer) {
    try {
      const bytes = new Uint8Array(buffer);
      const stream = new AHXStream(bytes);
      this.InitSong(stream);
    } catch (err) {
      console.error("AHX Load from Buffer Error:", err);
      throw err;
    }
  }

  InitSong(stream: AHXStream) {
    stream.pos = 3;
    this.Revision = stream.readByte();
    let SBPtr = 14;

    // Header
    const NamePtr = stream.readShort();
    this.Name = stream.readStringAt(NamePtr);
    this.SpeedMultiplier = ((stream.readByteAt(6) >> 5) & 3) + 1;

    this.PositionNr =
      ((stream.readByteAt(6) & 0xf) << 8) | stream.readByteAt(7);
    this.Restart = (stream.readByteAt(8) << 8) | stream.readByteAt(9);
    this.TrackLength = stream.readByteAt(10);
    this.TrackNr = stream.readByteAt(11);
    this.InstrumentNr = stream.readByteAt(12);
    this.SubsongNr = stream.readByteAt(13);

    // Subsongs
    for (let i = 0; i < this.SubsongNr; i++) {
      this.Subsongs.push(
        (stream.readByteAt(SBPtr + 0) << 8) | stream.readByteAt(SBPtr + 1),
      );
      SBPtr += 2;
    }

    // Position List
    for (let i = 0; i < this.PositionNr; i++) {
      const Pos: PositionType = { Track: [], Transpose: [] };
      for (let j = 0; j < 4; j++) {
        Pos.Track.push(stream.readByteAt(SBPtr++));
        let Transpose = stream.readByteAt(SBPtr++);
        if (Transpose & 0x80) Transpose = (Transpose & 0x7f) - 0x80; // signed char
        Pos.Transpose.push(Transpose);
      }
      this.Positions.push(Pos);
    }

    // Tracks
    const MaxTrack = this.TrackNr;
    for (let i = 0; i < MaxTrack + 1; i++) {
      const Track: TrackType[] = [];
      if ((stream.readByteAt(6) & 0x80) == 0x80 && i == 0) {
        // empty track
        for (let j = 0; j < this.TrackLength; j++) {
          Track.push({ Note: 0, Instrument: 0, FX: 0, FXParam: 0 });
        }
      } else {
        for (let j = 0; j < this.TrackLength; j++) {
          const Step = {
            Note: (stream.readByteAt(SBPtr) >> 2) & 0x3f,
            Instrument:
              ((stream.readByteAt(SBPtr) & 0x3) << 4) |
              (stream.readByteAt(SBPtr + 1) >> 4),
            FX: stream.readByteAt(SBPtr + 1) & 0xf,
            FXParam: stream.readByteAt(SBPtr + 2),
          };
          Track.push(Step);
          SBPtr += 3;
        }
      }
      this.Tracks.push(Track);
    }

    // Instruments
    // Pointer-Logik fixen: Wir starten nach dem Songnamen
    let currentNamePtr = (stream.readByteAt(4) << 8) | stream.readByteAt(5);
    currentNamePtr += this.Name.length + 1;

    // Resetting instruments array
    // Instrument 0 ist immer leer/dummy
    this.Instruments = [this._createDefaultInstrument()];

    for (let i = 1; i < this.InstrumentNr + 1; i++) {
      const Instrument = this._createDefaultInstrument();

      // Name lesen und Pointer weiterschieben
      Instrument.Name = stream.readStringAt(currentNamePtr);
      currentNamePtr += Instrument.Name.length + 1;

      Instrument.Volume = stream.readByteAt(SBPtr + 0);
      Instrument.FilterSpeed =
        ((stream.readByteAt(SBPtr + 1) >> 3) & 0x1f) |
        ((stream.readByteAt(SBPtr + 12) >> 2) & 0x20);
      Instrument.WaveLength = stream.readByteAt(SBPtr + 1) & 0x7;
      Instrument.Envelope.aFrames = stream.readByteAt(SBPtr + 2);
      Instrument.Envelope.aVolume = stream.readByteAt(SBPtr + 3);
      Instrument.Envelope.dFrames = stream.readByteAt(SBPtr + 4);
      Instrument.Envelope.dVolume = stream.readByteAt(SBPtr + 5);
      Instrument.Envelope.sFrames = stream.readByteAt(SBPtr + 6);
      Instrument.Envelope.rFrames = stream.readByteAt(SBPtr + 7);
      Instrument.Envelope.rVolume = stream.readByteAt(SBPtr + 8);
      Instrument.FilterLowerLimit = stream.readByteAt(SBPtr + 12) & 0x7f;
      Instrument.VibratoDelay = stream.readByteAt(SBPtr + 13);
      Instrument.HardCutReleaseFrames =
        (stream.readByteAt(SBPtr + 14) >> 4) & 7;
      Instrument.HardCutRelease = stream.readByteAt(SBPtr + 14) & 0x80 ? 1 : 0;
      Instrument.VibratoDepth = stream.readByteAt(SBPtr + 14) & 0xf;
      Instrument.VibratoSpeed = stream.readByteAt(SBPtr + 15);
      Instrument.SquareLowerLimit = stream.readByteAt(SBPtr + 16);
      Instrument.SquareUpperLimit = stream.readByteAt(SBPtr + 17);
      Instrument.SquareSpeed = stream.readByteAt(SBPtr + 18);
      Instrument.FilterUpperLimit = stream.readByteAt(SBPtr + 19) & 0x3f;
      Instrument.PList.Speed = stream.readByteAt(SBPtr + 20);
      Instrument.PList.Length = stream.readByteAt(SBPtr + 21);
      SBPtr += 22;

      for (let j = 0; j < Instrument.PList.Length; j++) {
        const Entry: EntryType = {
          Note: 0,
          Fixed: 0,
          Waveform: 0,
          FX: [0, 0],
          FXParam: [0, 0],
        };
        Entry.FX[0] = (stream.readByteAt(SBPtr + 0) >> 2) & 7;
        Entry.FX[1] = (stream.readByteAt(SBPtr + 0) >> 5) & 7;
        Entry.Waveform =
          ((stream.readByteAt(SBPtr + 0) << 1) & 6) |
          (stream.readByteAt(SBPtr + 1) >> 7);
        Entry.Fixed = (stream.readByteAt(SBPtr + 1) >> 6) & 1;
        Entry.Note = stream.readByteAt(SBPtr + 1) & 0x3f;
        Entry.FXParam[0] = stream.readByteAt(SBPtr + 2);
        Entry.FXParam[1] = stream.readByteAt(SBPtr + 3);
        Instrument.PList.Entries.push(Entry);
        SBPtr += 4;
      }
      this.Instruments.push(Instrument);
    }
  }

  // Hilfsmethode, damit der Code sauberer bleibt
  _createDefaultInstrument(): InstrumentType {
    return {
      Name: "",
      Volume: 0,
      WaveLength: 0,
      Envelope: {
        aFrames: 0,
        aVolume: 0,
        dFrames: 0,
        dVolume: 0,
        sFrames: 0,
        rFrames: 0,
        rVolume: 0,
      },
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
    };
  }
}
