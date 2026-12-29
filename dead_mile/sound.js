const shots = {
  rifle: ['rifle','rifle2','rifle3'], shotgun: ['shotgun','shotgun2','shotgun3'],
  minigun: ['rotor1','rotor2','rotor3','rotor4','rotor5'],
  grenade: ['grenade','grenade2'], sniper: ['sniper','sniper2'], tesla: ['tesla','tesla2']
};
const effects = {
  ...shots, pump: ['pump1','pump2'], reload: ['reload'], hurt: ['impact'], slam: ['boom'], barrel: ['barrel'],
  kill: ['death1','death2','death3'], growl: ['growl'], boss: ['roar'],
  step: ['step1','step2','step3','step4'],
  select: ['switch'], boost: ['bell'], breach: ['coin'], warning: ['warning']
};

export function createAudio() {
  const ctx = new AudioContext();
  const bus = ctx.createGain();
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.ratio.value = 6;
  bus.gain.value = 0;
  compressor.connect(bus).connect(ctx.destination);

  const samples = {};
  function load(file) {
    return samples[file] ??= fetch(`./assets/sounds/${file}.mp3`)
      .then(response => response.arrayBuffer())
      .then(bytes => ctx.decodeAudioData(bytes))
      .catch(() => null);
  }
  for (const file of Object.values(effects).flat()) load(file);
  const queues = {};
  function choose(name) {
    const bank = effects[name];
    if (bank.length === 1) return bank[0];
    const queue = queues[name] ??= {left:[]};
    if (!queue.left.length) queue.left.push(...bank);
    const choices = queue.left.filter(sample => sample !== queue.last);
    queue.last = choices[Math.floor(Math.random()*choices.length)];
    queue.left.splice(queue.left.indexOf(queue.last),1);
    return queue.last;
  }
  let enabled = false, music = 0;
  const noise = ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
  const wave = noise.getChannelData(0);
  for (let i=0;i<wave.length;i++) wave[i] = Math.random()*2-1;
  const weather = {
    desert:[320,.086],city:[160,.14],snow:[740,.083],mill:[86,.22],forest:[1030,.052]
  };
  // Декодирование может закончиться после паузы или смены локации.
  function loop(output) {
    let current, source, gain, started, offset = 0;
    return async (id,volume) => {
      if (current===id) return;
      current = id;
      if (source) {
        const now = ctx.currentTime;
        offset = (offset+now-started)%source.buffer.duration;
        gain.gain.setTargetAtTime(0,now,.022);
        source.stop(now+.12);
        source = null;
      }
      if (!id) return;
      const buffer = weather[id] ? noise : await load(id);
      if (id!==current || !buffer || source) return;
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      gain = ctx.createGain();
      gain.gain.value = 0;
      started = ctx.currentTime;
      gain.gain.setTargetAtTime(volume,started,.085);
      if (weather[id]) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = weather[id][0];
        filter.Q.value = id==='mill' ? 3 : .63;
        source.connect(filter).connect(gain);
      } else source.connect(gain);
      gain.connect(output);
      source.start(started,offset%buffer.duration);
    };
  }
  const musicBus = ctx.createGain();
  musicBus.connect(ctx.destination);
  const soundtrack = loop(musicBus), ambience = loop(compressor);
  let location;
  function ambient(id) {
    if (location===id) return;
    location = id;
    ambience(enabled ? id : null,weather[id]?.[1] ?? .39);
    soundtrack(id && music ? 'night-run' : null,1);
  }
  function sweep(from,to,duration,delay,volume) {
    const at = ctx.currentTime+delay;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = 12;
    filter.frequency.setValueAtTime(from,at);
    filter.frequency.exponentialRampToValueAtTime(to,at+duration);
    gain.gain.setValueAtTime(0,at);
    gain.gain.linearRampToValueAtTime(volume,at+duration*.45);
    gain.gain.linearRampToValueAtTime(0,at+duration);
    source.connect(filter).connect(gain).connect(compressor);
    source.start(at);
    source.stop(at+duration);
  }
  async function play(name, volume = 1, pan = 0, pitch = 1, delay = 0) {
    if (!enabled) return;
    if (name==='ranger') {
      for (let i=0;i<3;i++) sweep(2800-i*320,310,.43,i*.22,1.8);
      return;
    }
    if (name==='scout') {
      play('tesla',1,-.55,1.24);
      play('tesla',.88,.55,.72,.15);
      play('slam',.8,0,.68,.26);
      return;
    }
    if (name==='ghost') {
      sweep(2200,90,1.2,0,2.1);
      play('boost',.96,0,.49);
      play('boost',.48,.33,.365,.36);
      return;
    }
    if (name === 'won') {
      play('reload',.5);
      play('boost',.6,0,1.1,.16);
      play('boost',.5,0,1.45,.38);
      return;
    }
    if (name === 'lost') return play('boss',.75,0,.7);
    const file = choose(name);
    const buffer = await samples[file];
    if (!enabled || !buffer) return;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    const stereo = ctx.createStereoPanner();
    source.buffer = buffer;
    const gun = !!shots[name];
    source.playbackRate.value = pitch * (gun ? .93+Math.random()*.14 : .98+Math.random()*.04);
    gain.gain.value = volume * (gun ? .77+Math.random()*.27 : 1);
    if (gun) pan += (Math.random()-.5)*.11;
    stereo.pan.value = Math.max(-1,Math.min(1,pan));
    source.connect(gain).connect(stereo).connect(compressor);
    source.start(now+delay);
  }
  function enable(soundLevel,musicLevel) {
    enabled = soundLevel>0;
    music = musicLevel;
    location = undefined;
    if ((enabled || music) && ctx.state !== 'running') ctx.resume();
    bus.gain.setTargetAtTime(soundLevel/100,ctx.currentTime,.009);
    musicBus.gain.setTargetAtTime(music*.0014,ctx.currentTime,.04);
  }
  return {play,enable,ambient};
}
