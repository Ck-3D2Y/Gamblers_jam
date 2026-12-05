// ------------------------------------------------------------
// audio.js — every sound in the game, no audio files needed
// ------------------------------------------------------------
// All the SFX are generated live with the Web Audio API: one oscillator,
// a pitch slide, and a volume fade. That meant zero sound files to ship
// and we could tweak a sound by changing two numbers.
//
// Retro pass: we moved almost everything to square / triangle waves.
// Those are the waveforms the NES and Game Boy sound chips actually had,
// so it instantly sounds "8-bit" instead of "modern synth".

class SoundFX {
  constructor() {
    this.ctx = null;
  }

  // Browsers block audio until the player clicks/taps something, so we
  // create (or resume) the AudioContext lazily from inside click handlers.
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  /**
   * The one function every sound goes through.
   * freq -> endFreq is the pitch slide (down = "impact", up = "boing").
   */
  playTone(freq, endFreq, duration, type = 'square', volume = 0.15) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    // exponentialRamp can't hit 0, hence the Math.max / 0.001 floors
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  // Square waves are LOUD compared to sine, so the volumes here are lower
  // than before. Otherwise a big fight turned into a wall of buzz.
  swing() {
    this.playTone(380, 160, 0.08, 'square', 0.06);
  }

  hit() {
    this.playTone(200, 60, 0.1, 'square', 0.09);
  }

  dash() {
    this.playTone(620, 200, 0.12, 'triangle', 0.14);
  }

  // Rising pitch = going up. Classic platformer jump sound.
  jump() {
    this.playTone(260, 620, 0.12, 'square', 0.06);
  }

  bumper() {
    this.playTone(300, 900, 0.14, 'triangle', 0.16);
  }

  // Sawtooth is the "noisiest" waveform we have, good for a crunchy landing.
  slam() {
    this.playTone(180, 35, 0.3, 'sawtooth', 0.16);
  }

  playerHurt() {
    this.playTone(160, 50, 0.16, 'square', 0.1);
  }

  enemyDie() {
    this.playTone(520, 90, 0.14, 'square', 0.07);
  }

  // The Bounce Back is the core mechanic, so it gets a little victory
  // arpeggio (C-E-G-C) instead of a single beep. It should feel like a
  // reward, not a death.
  bounceBack() {
    if (!this.ctx) return;
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, n, 0.14, 'square', 0.08), idx * 70);
    });
  }

  waveStart() {
    if (!this.ctx) return;
    this.playTone(220, 220, 0.12, 'square', 0.07);
    setTimeout(() => this.playTone(330, 330, 0.12, 'square', 0.07), 120);
    setTimeout(() => this.playTone(440, 440, 0.2, 'square', 0.07), 240);
  }

  // Tiny "blip" for menu buttons, like a cursor move on an old console.
  uiClick() {
    this.playTone(880, 880, 0.04, 'square', 0.05);
  }
}

export const sfx = new SoundFX();

// Background track. TODO(team): double-check this is still the song you want
// for the retro version, and that it's OK to use for the jam.
const YT_VIDEO_ID = '4X8P5K9pVMc';

// Music is a bit of a two-plan setup:
//   Plan A: play our track through a hidden YouTube embed.
//   Plan B: if YouTube is blocked (school wifi, itch iframe rules, offline),
//           fall back to a little chiptune loop we generate ourselves.
// That way the game is never silent.
class MusicController {
  constructor() {
    this.ytPlayer = null;
    this.ytReady = false;
    this.ytFailed = false;
    this.started = false;
    this.muted = false;
    this.synthTimer = null;
    this.step = 0;

    this.initYouTubeAPI();
  }

  initYouTubeAPI() {
    // Load YouTube IFrame API asynchronously so it never blocks game startup
    window.onYouTubeIframeAPIReady = () => {
      if (!window.YT || !window.YT.Player) {
        this.ytFailed = true;
        return;
      }
      const el = document.getElementById('yt-music-player');
      if (!el) return;

      this.ytPlayer = new window.YT.Player('yt-music-player', {
        height: '1',
        width: '1',
        videoId: YT_VIDEO_ID,
        playerVars: {
          autoplay: 0,
          controls: 0,
          loop: 1,
          playlist: YT_VIDEO_ID, // YouTube only loops if the video is also its own playlist (weird but true)
          rel: 0,
          modestbranding: 1,
        },
        events: {
          onReady: () => {
            this.ytReady = true;
            this.ytPlayer.setVolume(45);
            if (this.started && !this.muted && !this.ytFailed) {
              this.ytPlayer.playVideo();
            }
          },
          onError: () => {
            // Embedding disabled or offline -> fall back to built-in synth track
            this.ytFailed = true;
            if (this.started && !this.muted) {
              this.startSynthLoop();
            }
          },
        },
      });
    };

    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.onerror = () => {
        this.ytFailed = true;
      };
      document.head.appendChild(tag);
    }
  }

  start() {
    this.started = true;
    sfx.init();
    if (this.muted) return;

    if (this.ytReady && !this.ytFailed && this.ytPlayer?.playVideo) {
      this.ytPlayer.playVideo();
      // Verify playback actually starts; if blocked/errored, start synth fallback
      setTimeout(() => {
        if (!this.started || this.muted) return;
        const state = this.ytPlayer?.getPlayerState?.();
        if (state !== 1 && state !== 3) {
          this.ytFailed = true;
          this.startSynthLoop();
        }
      }, 2800);
    } else if (this.ytFailed) {
      this.startSynthLoop();
    } else {
      // Wait briefly for YT API; if still not ready, run synth fallback
      setTimeout(() => {
        if (this.started && !this.muted && !this.ytReady) {
          this.ytFailed = true;
          this.startSynthLoop();
        }
      }, 3000);
    }
  }

  toggle() {
    this.muted = !this.muted;
    if (this.muted) {
      if (this.ytReady && this.ytPlayer?.pauseVideo) {
        this.ytPlayer.pauseVideo();
      }
      this.stopSynthLoop();
    } else {
      this.start();
    }
    return !this.muted;
  }

  // The fallback chiptune. It's a simple 8-step sequencer:
  // triangle bass (the NES literally used triangle for bass), a short
  // "kick" made from a fast pitch drop, and a square-wave arpeggio lead.
  startSynthLoop() {
    if (this.synthTimer || this.muted) return;
    sfx.init();
    const bassNotes = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
    const leadNotes = [220, 261.63, 329.63, 440, 392, 329.63, 293.66, 329.63];

    this.synthTimer = setInterval(() => {
      if (this.muted || !sfx.ctx) return;
      const i = this.step % 8;

      // Triangle bass, NES-style
      sfx.playTone(bassNotes[i], bassNotes[i], 0.16, 'triangle', 0.11);

      // Kick pulse on beats 0, 2, 4, 6
      if (i % 2 === 0) {
        sfx.playTone(120, 40, 0.08, 'square', 0.05);
      }

      // Arpeggio lead (square wave = that classic chip "beep")
      if (this.step % 2 === 0) {
        const note = leadNotes[(this.step / 2) % leadNotes.length];
        sfx.playTone(note, note, 0.12, 'square', 0.025);
      }

      this.step++;
    }, 185); // ~162 BPM in 8th notes, fast enough to feel like an arcade game
  }

  stopSynthLoop() {
    if (this.synthTimer) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
  }
}

export const music = new MusicController();
