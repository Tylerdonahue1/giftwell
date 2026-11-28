export function elevenLabsConfigured(): boolean {
  return Boolean(process.env.ELEVENLABS_API_KEY);
}

export async function composeSong(prompt: string): Promise<{ mode: "elevenlabs" | "stub"; audio: Buffer | null; note: string }> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) {
    return { mode: "stub", audio: null, note: "ElevenLabs stub. The reveal page plays a short demo tone." };
  }
  const url = process.env.ELEVENLABS_MUSIC_URL ?? "https://api.elevenlabs.io/v1/music";
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": key,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      prompt,
      music_length_ms: 30_000,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`ElevenLabs returned ${response.status}: ${detail.slice(0, 180)}`);
  }
  const audio = Buffer.from(await response.arrayBuffer());
  return { mode: "elevenlabs", audio, note: "Song generated with ElevenLabs." };
}

export function demoToneWav(seconds = 8): Buffer {
  const sampleRate = 22050;
  const samples = sampleRate * seconds;
  const data = Buffer.alloc(44 + samples * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + samples * 2, 4);
  data.write("WAVE", 8);
  data.write("fmt ", 12);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(sampleRate, 24);
  data.writeUInt32LE(sampleRate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(samples * 2, 40);
  for (let index = 0; index < samples; index += 1) {
    const time = index / sampleRate;
    const envelope = Math.sin((Math.PI * time) / seconds);
    const sample = Math.sin(2 * Math.PI * 392 * time) * 0.18 * envelope + Math.sin(2 * Math.PI * 523.25 * time) * 0.08 * envelope;
    data.writeInt16LE(Math.round(sample * 32767), 44 + index * 2);
  }
  return data;
}
