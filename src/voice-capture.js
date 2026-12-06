export async function openVoiceCapture({onClip,onStop,onTimeout,onSpeech}) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}
  });
  let context;
  try {
    context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    await context.resume();
    const samples = new Uint8Array(analyser.fftSize);
    const recorder = new MediaRecorder(stream,{audioBitsPerSecond:32000});
    const chunks = [];
    let frame, idle, limit, lastVoice, onset;
    let stopped = false;

    function stop() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(frame);
      clearTimeout(idle);
      clearTimeout(limit);
      if (recorder.state==='recording') recorder.stop();
      stream.getTracks().forEach(track=>track.stop());
      void context.close();
      onStop();
    }

    recorder.ondataavailable = event=>chunks.push(event.data);
    recorder.onstop = () => {
      const clip = new Blob(chunks,{type:recorder.mimeType});
      if (clip.size) onClip(clip);
    };
    idle = setTimeout(()=>{stop();onTimeout();},30000);
    function measure(now) {
      analyser.getByteTimeDomainData(samples);
      const rms = Math.sqrt(samples.reduce((sum,value)=>sum+((value-128)/128)**2,0)/samples.length);
      if (rms > 0.022) {
        lastVoice = now;
        onset ??= now;
        if (recorder.state==='inactive' && now-onset >= 65) {
          clearTimeout(idle);
          recorder.start();
          onSpeech();
          limit = setTimeout(stop,8000);
        }
      } else {
        onset = undefined;
        if (recorder.state==='recording' && now-lastVoice >= 1250) return stop();
      }
      frame = requestAnimationFrame(measure);
    }
    frame = requestAnimationFrame(measure);
    return stop;
  } catch (error) {
    stream.getTracks().forEach(track=>track.stop());
    if (context) void context.close();
    throw error;
  }
}
