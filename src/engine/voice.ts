export type VoiceMode = 'clean' | 'echo' | 'robot';
export const VOICE_MODES: { id: VoiceMode; name: string; description: string }[] = [
  { id: 'clean', name: 'Clean Studio', description: 'Gentle, warm studio sound' },
  { id: 'echo', name: 'Echo', description: 'Repeats in time with your beat' },
  { id: 'robot', name: 'Robot', description: 'Fun metallic robot voice' },
];

export interface VoiceChain { input: GainNode; output: GainNode; dispose(): void; }

/** Shared by live playback and offline rendering so both sound the same. */
export function createVoiceChain(ctx: BaseAudioContext, mode: VoiceMode, bpm: number, dest: AudioNode): VoiceChain {
  const input = ctx.createGain();
  const output = ctx.createGain();
  output.connect(dest);
  const oscillators: OscillatorNode[] = [];
  const nodes: AudioNode[] = [input, output];

  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 80;
  const warm = ctx.createBiquadFilter();
  warm.type = 'lowshelf';
  warm.frequency.value = 220;
  warm.gain.value = 2;
  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 3000;
  presence.gain.value = 1.5;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.knee.value = 18;
  comp.ratio.value = 3;
  comp.attack.value = .008;
  comp.release.value = .2;
  input.connect(highpass); highpass.connect(warm); warm.connect(presence); presence.connect(comp);
  nodes.push(highpass, warm, presence, comp);

  if (mode === 'clean') {
    comp.connect(output);
  } else if (mode === 'echo') {
    const delay = ctx.createDelay(3);
    delay.delayTime.value = 60 / bpm * .75;
    const feedback = ctx.createGain();
    feedback.gain.value = .38;
    const wet = ctx.createGain();
    wet.gain.value = .45;
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 3200;
    comp.connect(output);
    comp.connect(delay);
    delay.connect(soften);
    soften.connect(feedback);
    feedback.connect(delay);
    soften.connect(wet);
    wet.connect(output);
    nodes.push(delay, feedback, wet, soften);
  } else {
    const ring = ctx.createGain();
    ring.gain.value = 0;
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.value = 55;
    const depth = ctx.createGain();
    depth.gain.value = .85;
    carrier.connect(depth);
    depth.connect(ring.gain);
    const metal = ctx.createDelay(.1);
    metal.delayTime.value = .008;
    const metalFeedback = ctx.createGain();
    metalFeedback.gain.value = .55;
    const metalWet = ctx.createGain();
    metalWet.gain.value = .5;
    const dry = ctx.createGain();
    dry.gain.value = .3;
    comp.connect(ring);
    ring.connect(output);
    comp.connect(dry); dry.connect(output);
    ring.connect(metal);
    metal.connect(metalFeedback); metalFeedback.connect(metal);
    metal.connect(metalWet); metalWet.connect(output);
    carrier.start(ctx.currentTime);
    oscillators.push(carrier);
    nodes.push(ring, carrier, depth, metal, metalFeedback, metalWet, dry);
  }
  let disposed = false;
  return {
    input, output,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const o of oscillators) { try { o.stop(); } catch { /* already stopped */ } }
      for (const n of nodes) { try { n.disconnect(); } catch { /* already disconnected */ } }
    },
  };
}
