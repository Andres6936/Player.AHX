const createEnvelope = () => ({
  aFrames: 0,
  aVolume: 0,
  dFrames: 0,
  dVolume: 0,
  sFrames: 0,
  rFrames: 0,
  rVolume: 0,
});

export class AHXVoice {
  constructor() {
    this.VoiceVolume = 0;
    this.VoicePeriod = 0;
    this.VoiceBuffer = [];
    this.Track = 0;
    this.Transpose = 0;
    this.NextTrack = 0;
    this.NextTranspose = 0;
    this.ADSRVolume = 0;
    this.ADSR = createEnvelope();
    this.Instrument = null;
    this.InstrPeriod = 0;
    this.TrackPeriod = 0;
    this.VibratoPeriod = 0;
    this.NoteMaxVolume = 0;
    this.PerfSubVolume = 0;
    this.TrackMasterVolume = 0x40;
    this.NewWaveform = 0;
    this.Waveform = 0;
    this.PlantSquare = 0;
    this.PlantPeriod = 0;
    this.IgnoreSquare = 0;
    this.TrackOn = 1;
    this.FixedNote = 0;
    this.VolumeSlideUp = 0;
    this.VolumeSlideDown = 0;
    this.HardCut = 0;
    this.HardCutRelease = 0;
    this.HardCutReleaseF = 0;
    this.PeriodSlideSpeed = 0;
    this.PeriodSlidePeriod = 0;
    this.PeriodSlideLimit = 0;
    this.PeriodSlideOn = 0;
    this.PeriodSlideWithLimit = 0;
    this.PeriodPerfSlideSpeed = 0;
    this.PeriodPerfSlidePeriod = 0;
    this.PeriodPerfSlideOn = 0;
    this.VibratoDelay = 0;
    this.VibratoCurrent = 0;
    this.VibratoDepth = 0;
    this.VibratoSpeed = 0;
    this.SquareOn = 0;
    this.SquareInit = 0;
    this.SquareWait = 0;
    this.SquareLowerLimit = 0;
    this.SquareUpperLimit = 0;
    this.SquarePos = 0;
    this.SquareSign = 0;
    this.SquareSlidingIn = 0;
    this.SquareReverse = 0;
    this.FilterOn = 0;
    this.FilterInit = 0;
    this.FilterWait = 0;
    this.FilterLowerLimit = 0;
    this.FilterUpperLimit = 0;
    this.FilterPos = 0;
    this.FilterSign = 0;
    this.FilterSpeed = 0;
    this.FilterSlidingIn = 0;
    this.IgnoreFilter = 0;
    this.PerfCurrent = 0;
    this.PerfSpeed = 0;
    this.PerfWait = 0;
    this.WaveLength = 0;
    this.PerfList = null;
    this.NoteDelayWait = 0;
    this.NoteDelayOn = 0;
    this.NoteCutWait = 0;
    this.NoteCutOn = 0;
    this.AudioSource = [];
    this.AudioPeriod = 0;
    this.AudioVolume = 0;
  }

  calcADSR() {
    this.ADSR.aFrames = this.Instrument.Envelope.aFrames;
    this.ADSR.aVolume =
      (this.Instrument.Envelope.aVolume * 256) / this.ADSR.aFrames;
    this.ADSR.dFrames = this.Instrument.Envelope.dFrames;
    this.ADSR.dVolume =
      ((this.Instrument.Envelope.dVolume - this.Instrument.Envelope.aVolume) *
        256) /
      this.ADSR.dFrames;
    this.ADSR.sFrames = this.Instrument.Envelope.sFrames;
    this.ADSR.rFrames = this.Instrument.Envelope.rFrames;
    this.ADSR.rVolume =
      ((this.Instrument.Envelope.rVolume - this.Instrument.Envelope.dVolume) *
        256) /
      this.ADSR.rFrames;
  }
}
